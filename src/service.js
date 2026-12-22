// Starmap service layer: the single source of truth used by resolvers (UI),
// Rovo actions, Jira triggers, the scheduled snapshot and the seed consumer.
//
// Flow: Jira + KVS -> engine `data` -> analyze() -> answers / writes.
// Pure helpers (no I/O) are exported with a leading `compute` so they can be
// unit-tested without Forge.

import { publishGlobal } from '@forge/realtime';
import { route } from '@forge/api';
import { Queue } from '@forge/events';
import { analyze, applyLinks, effectiveGoals, isActive } from './engine/align.js';
import { rescueDarkGoal } from './engine/suggest.js';
import { Corpus } from './engine/text.js';
import * as jira from './data/jira.js';
import * as store from './data/goals.js';
import { loadAtlassianGoals, isGoalActive } from './data/twg.js';

export const CHANNEL = 'starmap-events';
const REQUEST_MATCH = 0.12; // same evidence threshold the rescue engine uses
const DAY = 86400000;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const nowIso = () => new Date().toISOString();
const TWG_CACHE_MS = 10 * 60 * 1000; // Teamwork Graph result reuse window
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Publish a realtime event; never let a realtime hiccup break the real work.
 * Returns true when the publish went through (used only for the evidence log).
 */
export async function publish(payload) {
  try {
    await publishGlobal(CHANNEL, payload);
    return true;
  } catch (err) {
    console.warn('Starmap realtime publish failed', err?.message);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Evidence log ("Activity" panel in the UI)
//
// Main actions return a small `trace` array next to their usual fields, so a
// person can see which Atlassian API did what, with the real ids. Entries hold
// only public identifiers (issue keys, goal ids, batch ids) and short plain
// text: never tokens, request bodies or descriptions.
// ---------------------------------------------------------------------------

export const TRACE_API = {
  search: 'Jira REST · POST /rest/api/3/search/jql',
  property: (key) => `Jira REST · PUT /rest/api/3/issue/${key}/properties/starmap`,
  createIssue: 'Jira REST · POST /rest/api/3/issue',
  twg: 'Teamwork Graph · atlassianUserGoalsAndProjects',
  realtime: `Forge Realtime · publishGlobal ${CHANNEL}`,
  kvs: (key) => `Forge KVS · ${key}`,
  queue: 'Forge Events · Queue seed-queue',
};
const TRACE_MAX = 30; // per action: enough to show a heal batch, small enough to stay light

/** One evidence-log entry: { event, api, id, state: 'ok'|'failed'|'skipped', at }. */
export function traceEntry(event, api, id = null, state = 'ok') {
  return {
    event: String(event).slice(0, 160),
    api,
    id: id == null ? null : String(id).slice(0, 120),
    state,
    at: nowIso(),
  };
}

/** Keep a trace short: the first entries plus the closing summary entries. */
function capTrace(list, tail = 3) {
  if (list.length <= TRACE_MAX) return list;
  return [...list.slice(0, TRACE_MAX - tail), ...list.slice(-tail)];
}

const realtimeTrace = (ok, event, id) =>
  traceEntry(ok ? event : 'Could not notify open maps (they refresh on their own)', TRACE_API.realtime, id, ok ? 'ok' : 'failed');

/** Engine output is UI-bound: drop the Map (not JSON-serialisable). */
export function stripAnalysis(analysis) {
  const { goalById, ...rest } = analysis;
  return rest;
}

function requireKey(key) {
  if (!key || !/^[A-Z][A-Z0-9_]*-\d+$/i.test(String(key))) throw new Error(`"${key}" is not a valid work item key.`);
  return String(key).toUpperCase();
}

const allItems = (data) => [...data.epics, ...data.issues];

// ---------------------------------------------------------------------------
// Pure computations (unit-testable)
// ---------------------------------------------------------------------------

/**
 * Hide suggestions a human already rejected on that item, so Starmap never
 * asks (or auto-links) the same thing twice.
 */
export function computeRespectRejections(analysis, data) {
  const rejected = new Map(allItems(data).map((x) => [x.key, x.rejectedGoalIds || []]));
  for (const it of analysis.items) {
    const no = rejected.get(it.key) || [];
    const s = it.suggestion;
    if (!s?.goalId || !no.includes(s.goalId)) continue;
    // Fall back to the best alternative a person has not rejected, but only
    // ever as a question: a rejection means "don't decide this for me".
    const alt = (s.alternatives || []).find((a) => !no.includes(a.goalId));
    it.suggestion = alt
      ? { ...alt, action: 'ask', reasons: [...(alt.reasons || []), `"${s.goalName}" was rejected for this item`], alternatives: [] }
      : { ...s, action: 'none', reasons: [...(s.reasons || []), 'A person rejected this goal for this item'] };
  }
  const strays = analysis.items.filter((it) => it.active && !it.goalIds.length);
  analysis.strays = strays;
  analysis.autoFixes = strays.filter((it) => it.suggestion?.action === 'auto');
  analysis.questions = strays.filter((it) => it.suggestion?.action === 'ask');
  return analysis;
}

export function computeAnalysis(data, now = nowIso()) {
  return computeRespectRejections(analyze(data, { now }), data);
}

/** Open customer requests whose text matches a goal (evidence still waiting). */
export function computeRequestsForGoal(goal, data, { onlyOpen = true } = {}) {
  if (!goal) return [];
  const corpus = new Corpus();
  corpus.add('goal', [goal.name, goal.name, goal.description].join(' '));
  for (const r of data.requests) corpus.add(`req:${r.key}`, [r.summary, r.description].join(' '));
  return data.requests.filter(
    (r) => (!onlyOpen || isActive(r)) && corpus.similarity(`req:${r.key}`, 'goal').score >= REQUEST_MATCH
  );
}

/** The goal a customer request is evidence for (best match over all goals), or null. */
export function computeGoalForRequest(request, data) {
  const corpus = new Corpus();
  for (const g of data.goals) corpus.add(`goal:${g.id}`, [g.name, g.name, g.description].join(' '));
  for (const r of data.requests) corpus.add(`req:${r.key}`, [r.summary, r.description].join(' '));
  const best = data.goals
    .map((g) => ({ g, score: corpus.similarity(`req:${request.key}`, `goal:${g.id}`).score }))
    .sort((a, b) => b.score - a.score)[0];
  // Softer than the evidence threshold: here we only label one request with its closest goal.
  return best && best.score >= REQUEST_MATCH / 2 ? best.g : null;
}

/** "What if we dropped this goal?" -> who and what loses its reason to exist. */
export function computeWhatIf(data, dropGoalId, now = nowIso()) {
  const goal = data.goals.find((g) => g.id === dropGoalId);
  if (!goal) throw new Error('Goal not found.');
  const before = analyze(data, { now });

  // Remove the goal everywhere, as if it never existed.
  const after = structuredClone(data);
  after.goals = after.goals.filter((g) => g.id !== dropGoalId);
  for (const it of allItems(after)) it.goalIds = (it.goalIds || []).filter((id) => id !== dropGoalId);
  const afterAnalysis = analyze(after, { now });

  const afterByKey = new Map(afterAnalysis.items.map((it) => [it.key, it]));
  const orphaned = before.items.filter(
    (it) => it.active && it.goalIds.includes(dropGoalId) && !afterByKey.get(it.key)?.goalIds.length
  );
  const issueByKey = new Map(data.issues.map((i) => [i.key, i]));
  const people = new Set(orphaned.map((it) => issueByKey.get(it.key)?.assignee).filter(Boolean));

  return {
    goalId: goal.id,
    goalName: goal.name,
    orphanedItems: orphaned.map((it) => it.key),
    orphanedPeople: [...people].sort(),
    unansweredRequests: computeRequestsForGoal(goal, data).map((r) => r.key),
    scoreBefore: before.score,
    scoreAfter: afterAnalysis.score,
  };
}

/** The current user's last 30 days: tickets touched and distinct goals they served. */
export function computeMyImpact(data, accountId, now = nowIso()) {
  if (!accountId) return { goalsMoved: 0, ticketsThisMonth: 0 };
  const since = Date.parse(now) - 30 * DAY;
  const epicByKey = new Map(data.epics.map((e) => [e.key, e]));
  const mine = data.issues.filter(
    (i) => i.assigneeAccountId === accountId && Date.parse(i.jiraUpdated || i.updated || 0) >= since
  );
  const goals = new Set();
  for (const i of mine) for (const g of effectiveGoals(i, epicByKey).goalIds) goals.add(g);
  return { goalsMoved: goals.size, ticketsThisMonth: mine.length };
}

/** Everything the issue panel needs for one work item. */
export function computeIssueContext(data, issueKey, { accountId, now = nowIso() } = {}) {
  const analysis = computeAnalysis(data, now);
  const goalStats = new Map(analysis.goals.map((g) => [g.id, g]));
  const item = analysis.items.find((it) => it.key === issueKey) || null;
  const myImpact = computeMyImpact(data, accountId, now);
  const workOf = (g) => (g ? { active: g.activeCount, total: g.workCount } : { active: 0, total: 0 });
  // Every goal, for the panel's "link to a goal" picker.
  const pickerGoals = analysis.goals.map((g) => ({ id: g.id, name: g.name, state: g.state }));

  if (!item) {
    // Customer request (or a skipped type): show which goal it is evidence for.
    const request = data.requests.find((r) => r.key === issueKey);
    const matched = request ? computeGoalForRequest(request, data) : null;
    const goal = matched ? goalStats.get(matched.id) : null;
    return {
      item: request ? { key: request.key, type: 'request', summary: request.summary, active: isActive(request), org: request.org } : null,
      link: null,
      goal,
      linkedGoals: goal ? [goal] : [],
      goals: pickerGoals,
      noGoals: !data.goals.length,
      via: goal ? 'evidence' : null,
      epic: null,
      suggestion: null,
      goalWork: workOf(goal),
      waitingRequests: 0,
      myImpact,
    };
  }

  const goal = item.goalIds.length ? goalStats.get(item.goalIds[0]) || null : null;
  const epic = item.epicKey ? data.epics.find((e) => e.key === item.epicKey) || null : null;
  const source = allItems(data).find((x) => x.key === issueKey);
  // For epic-inherited links, the "how" lives on the epic's property.
  const linkSource = item.via === 'epic' ? epic : source;
  return {
    item: {
      ...item,
      status: source?.statusName || source?.status,
      assignee: source?.assignee || null,
      linkedBy: source?.linkedBy || null,
    },
    link: item.goalIds.length
      ? {
          linkedBy: linkSource?.linkedBy || null,
          confidence: linkSource?.linkConfidence ?? null,
          reasons: linkSource?.linkReasons || [],
          via: item.via,
        }
      : null,
    goal,
    linkedGoals: item.goalIds.map((id) => goalStats.get(id)).filter(Boolean),
    goals: pickerGoals,
    noGoals: !data.goals.length,
    rejectedGoalIds: source?.rejectedGoalIds || [],
    via: item.via,
    epic: epic ? { key: epic.key, summary: epic.summary, goalIds: epic.goalIds } : null,
    suggestion: item.suggestion?.goalId && item.suggestion.action !== 'none' ? item.suggestion : null,
    goalWork: workOf(goal),
    waitingRequests: goal ? computeRequestsForGoal(goal, data).length : 0,
    myImpact,
  };
}

/** History entry for today, replacing any entry already written today. */
export function computeHistory(history, analysis, date = nowIso().slice(0, 10)) {
  const entry = {
    date,
    score: analysis.score,
    goals: Object.fromEntries(analysis.goals.map((g) => [g.id, g.state])),
  };
  return [...(history || []).filter((h) => h.date !== date), entry]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-120);
}

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

/** Goals from KVS + work items from Jira, in engine `data` shape. */
export async function loadData({ asApp = false } = {}) {
  const [goals, config] = await Promise.all([store.listGoals(), store.getConfig()]);
  const work = await jira.loadWorkItems({ projectKeys: config.projectKeys, asApp });
  const data = { goals, ...work };
  await mergeAtlassianGoals(data, { asApp, mode: config.atlassianGoals });
  dropUnknownGoals(data);
  return data;
}

/**
 * Add Atlassian Goals read through Teamwork Graph (read-only, never written back).
 * Teamwork Graph only works as the signed-in user, so user calls refresh a KVS
 * cache and app-context calls (triggers, queue, schedule) reuse that cache.
 * Never fails the load: when the graph is unavailable Starmap goals still work.
 */
async function mergeAtlassianGoals(data, { asApp, mode = 'all' }) {
  let twg = null;
  // Where the goals came from, for the evidence log: live | cached | unavailable | hidden.
  let source = 'unavailable';
  if (mode === 'none') {
    data.twg = { available: false, reason: 'Atlassian goals are hidden in the current scope.', notes: [], count: 0, mode, source: 'hidden' };
    return;
  }
  if (asApp) {
    twg = await store.getValue('twg:cache').catch(() => null);
    if (twg?.available) source = 'cached';
  } else {
    // Teamwork Graph can take seconds; reuse a recent result so every click stays fast.
    // Each person sees only the goals they can access, so the cache is per user.
    const me = await jira.jira(route`/rest/api/3/myself`).catch(() => null);
    const userKey = me?.accountId ? `twg:cache:${me.accountId}` : null;
    const cached = userKey ? await store.getValue(userKey).catch(() => null) : null;
    const fresh = cached?.at && Date.now() - Date.parse(cached.at) < TWG_CACHE_MS;
    if (fresh) {
      twg = cached;
      source = 'cached';
    } else {
      const workItems = [...data.epics, ...data.issues].filter((x) => x.id).map((x) => ({ key: x.key, id: String(x.id) }));
      twg = await loadAtlassianGoals({ workItems, timeoutMs: 6000 }).catch((e) => ({ available: false, reason: e.message, goals: [], links: {} }));
      if (twg?.available) {
        source = 'live';
        const entry = { ...twg, at: nowIso() };
        if (userKey) await store.setValue(userKey, entry).catch(() => {});
        // Background jobs (asApp) only use goal ids for matching and never display this list.
        await store.setValue('twg:cache', entry).catch(() => {});
      } else if (cached?.available) {
        twg = { ...cached, notes: [...(cached.notes || []), 'Showing the last Teamwork Graph result.'] };
        source = 'cached';
      }
    }
  }
  data.twg = {
    available: !!twg?.available,
    reason: twg?.reason || null,
    notes: twg?.notes || [],
    count: 0,
    mode,
    total: (twg?.goals || []).length,
    source: twg?.available ? source : 'unavailable',
  };
  if (!twg?.available) return;
  const ours = new Set(data.goals.map((g) => g.id));
  // In 'linked' mode keep only goals that some in-scope work item contributes to.
  const inScope = new Set([...data.epics, ...data.issues].map((x) => x.key));
  const linkedIds = new Set(Object.entries(twg.links || {}).filter(([k]) => inScope.has(k)).flatMap(([, ids]) => ids));
  for (const x of [...data.epics, ...data.issues]) for (const id of x.goalIds || []) linkedIds.add(id);
  const active = (twg.goals || []).filter(
    (g) => isGoalActive(g.status) && !ours.has(g.id) && (mode !== 'linked' || linkedIds.has(g.id)),
  );
  data.goals.push(...active);
  data.twg.count = active.length;
  const byKey = new Map([...data.epics, ...data.issues].map((x) => [x.key, x]));
  for (const [key, ids] of Object.entries(twg.links || {})) {
    const item = byKey.get(key);
    if (item) item.goalIds = [...new Set([...(item.goalIds || []), ...ids])];
  }
}

// Links to deleted goals are ignored, so those items show up as strays again.
function dropUnknownGoals(data) {
  const known = new Set(data.goals.map((g) => g.id));
  for (const it of allItems(data)) it.goalIds = (it.goalIds || []).filter((id) => known.has(id));
}

/** Make sure a specific item (and its epic) is in `data`, even beyond the cap. */
async function ensureItem(data, key, { asApp = false } = {}) {
  const has = (k) => allItems(data).some((x) => x.key === k) || data.requests.some((r) => r.key === k);
  if (!has(key)) {
    try {
      jira.addNormalized(data, await jira.getIssue(key, { asApp }));
    } catch (err) {
      if (err.status === 404) throw new Error(`Work item ${key} was not found or you can't see it.`);
      throw err;
    }
  }
  const issue = data.issues.find((i) => i.key === key);
  if (issue?.epicKey && !has(issue.epicKey)) {
    try {
      jira.addNormalized(data, await jira.getIssue(issue.epicKey, { asApp }));
    } catch {
      // Epic not visible: the item is still analysable on its own.
    }
  }
  dropUnknownGoals(data);
  return data;
}

/**
 * Find a goal by id in the MERGED goal list (Starmap goals in KVS plus
 * Atlassian goals from Teamwork Graph, whose ids are ARIs). KVS is only asked
 * for Starmap-style ids, so an ARI never becomes a KVS key.
 * Pass `data` when it is already loaded to avoid a second load.
 */
export async function resolveGoal(goalId, { data = null, asApp = false } = {}) {
  if (!goalId) throw new Error('goalId is required.');
  const id = String(goalId);
  const inList = (d) => d?.goals?.find((g) => g.id === id) || null;
  let goal = inList(data);
  if (!goal && store.isStoredGoalId(id)) goal = await store.getGoal(id);
  if (!goal && !data) {
    data = await loadData({ asApp });
    goal = inList(data);
  }
  if (!goal) throw new Error('Goal not found. It may have been deleted or archived.');
  return { goal, data };
}

/** Drop long text from items sent to the UI; expose link confidence/reasons under both names. */
export function computeUiData(data) {
  const lean = ({ description, ...rest }) => rest;
  const withLink = (x) => ({ ...lean(x), confidence: x.linkConfidence ?? null, reasons: x.linkReasons || [] });
  return {
    ...data,
    goals: data.goals,
    epics: data.epics.map(withLink),
    issues: data.issues.map(withLink),
    requests: (data.requests || []).map(lean),
  };
}

/** Analysis items carry the stored link's confidence/reasons too (linkConfidence/linkReasons + aliases). */
export function computeUiAnalysis(analysis, data) {
  const byKey = new Map(allItems(data).map((x) => [x.key, x]));
  const stripped = stripAnalysis(analysis);
  const decorate = (it) => {
    const src = byKey.get(it.key);
    const linkConfidence = src?.linkConfidence ?? null;
    const linkReasons = src?.linkReasons || [];
    return { ...it, linkedBy: src?.linkedBy || null, linkConfidence, linkReasons, confidence: linkConfidence, reasons: linkReasons };
  };
  const items = stripped.items.map(decorate);
  const itemByKey = new Map(items.map((it) => [it.key, it]));
  const remap = (list) => (list || []).map((it) => itemByKey.get(it.key) || it);
  return {
    ...stripped,
    items,
    strays: remap(stripped.strays),
    autoFixes: remap(stripped.autoFixes),
    questions: remap(stripped.questions),
  };
}

// ---------------------------------------------------------------------------
// Resolver-facing operations
// ---------------------------------------------------------------------------

export async function getStarmap({ siteUrl } = {}) {
  const data = await loadData();
  const [history, config, seed] = await Promise.all([
    store.getHistory(),
    store.getConfig(),
    store.getValue('seed:status'),
  ]);
  return {
    analysis: computeUiAnalysis(computeAnalysis(data), data),
    data: computeUiData(data),
    goals: data.goals,
    history,
    config,
    seed: seed || { state: 'idle' },
    siteUrl: siteUrl || (await jira.getSiteUrl()),
    trace: computeLoadTrace(data, config),
  };
}

/** Evidence for a map load: the Jira search and the Teamwork Graph read. */
export function computeLoadTrace(data, config) {
  const items = data.epics.length + data.issues.length;
  const scope = config?.projectKeys?.length ? config.projectKeys.join(', ') : 'all projects';
  const twg = data.twg || {};
  const n = twg.count || 0;
  // `total` is every goal the graph returned; `count` is how many fit the current scope.
  const total = Math.max(twg.total || 0, n);
  const inScope = total > n ? ` (${n} in this scope)` : '';
  const twgEvent = {
    live: `Read ${total} Atlassian goal${total === 1 ? '' : 's'} live from Teamwork Graph${inScope}`,
    cached: `Used ${total} Atlassian goal${total === 1 ? '' : 's'} from the last Teamwork Graph read (cached)${inScope}`,
    hidden: 'Skipped Atlassian goals (hidden in the current scope)',
    unavailable: `Teamwork Graph unavailable${twg.reason ? `: ${twg.reason}` : ''}`,
  }[twg.source || 'unavailable'];
  return [
    traceEntry(
      `Loaded ${items} work item${items === 1 ? '' : 's'} and ${data.requests.length} customer request${data.requests.length === 1 ? '' : 's'}`,
      TRACE_API.search,
      scope,
    ),
    traceEntry(
      twgEvent,
      TRACE_API.twg,
      `${total} goal${total === 1 ? '' : 's'} · ${twg.source || 'unavailable'}`,
      twg.source === 'unavailable' || !twg.source ? 'failed' : twg.source === 'hidden' ? 'skipped' : 'ok',
    ),
  ];
}

/**
 * Write a link onto a work item. Reads the existing property first so demo
 * fields (lastActivity, outcome, rejections) survive every write.
 */
export async function setLink({ key, goalIds, linkedBy = 'human', confidence = null, reasons = [], asApp = false, extra = {} }) {
  const prev = (await jira.getProperty(key, { asApp })) || {};
  const value = {
    ...prev,
    ...extra,
    goalIds: [...new Set(goalIds || [])],
    linkedBy,
    confidence: confidence ?? null,
    reasons: (reasons || []).slice(0, 6),
    at: nowIso(),
  };
  await jira.setProperty(key, value, { asApp });
  return { prev, value };
}

/**
 * Heal: link every confident stray (or the given keys) to its suggested goal,
 * remember the batch for Undo, and tell every open Starmap.
 */
export async function heal({ keys, actor = 'auto', asApp = false } = {}) {
  const data = await loadData({ asApp });
  const analysis = computeAnalysis(data);
  const wanted = keys?.length ? new Set(keys.map(String)) : null;
  const targets = wanted
    ? analysis.items.filter(
        (it) => wanted.has(it.key) && !it.goalIds.length && it.suggestion?.goalId && it.suggestion.action !== 'none'
      )
    : analysis.autoFixes;

  if (!targets.length) {
    return {
      batchId: null,
      applied: [],
      failed: [],
      scoreBefore: analysis.score,
      scoreAfter: analysis.score,
      trace: [traceEntry('Heal found nothing confident enough to link', 'Starmap engine', null, 'skipped')],
    };
  }

  const linkedBy = actor === 'human' ? 'human' : 'auto';
  const results = await jira.mapLimit(targets, 5, async (it) => {
    const s = it.suggestion;
    try {
      const { prev } = await setLink({ key: it.key, goalIds: [s.goalId], linkedBy, confidence: s.confidence, reasons: s.reasons, asApp });
      return { key: it.key, goalId: s.goalId, goalName: s.goalName, confidence: s.confidence, reasons: s.reasons, prevGoalIds: prev.goalIds || [] };
    } catch (err) {
      return { key: it.key, error: err.message };
    }
  });

  const applied = results.filter((r) => !r.error);
  const failed = results.filter((r) => r.error);
  const scoreAfter = computeAnalysis(applyLinks(data, applied.map((a) => ({ key: a.key, goalId: a.goalId })))).score;
  const trace = results.map((r) =>
    r.error
      ? traceEntry(`Could not link ${r.key}: ${r.error}`, TRACE_API.property(r.key), r.key, 'failed')
      : traceEntry(`Linked ${r.key} to ${r.goalName}`, TRACE_API.property(r.key), r.key),
  );
  if (!applied.length) return { batchId: null, applied: [], failed, scoreBefore: analysis.score, scoreAfter: analysis.score, trace: capTrace(trace) };

  const batchId = newId();
  await store.setValue(`heal:${batchId}`, {
    at: nowIso(),
    items: applied.map((a) => ({ key: a.key, prevGoalIds: a.prevGoalIds, newGoalIds: [a.goalId] })),
  });
  await store.setValue('heal:last', batchId);
  const sent = await publish({ type: 'heal', batchId, count: applied.length, scoreBefore: analysis.score, scoreAfter });
  trace.push(
    traceEntry(`Saved Undo batch for ${applied.length} link${applied.length === 1 ? '' : 's'}`, TRACE_API.kvs(`heal:${batchId}`), batchId),
    realtimeTrace(sent, `Told every open map about the heal (alignment ${analysis.score}% to ${scoreAfter}%)`, batchId),
  );
  return {
    batchId,
    applied: applied.map(({ prevGoalIds, ...a }) => a),
    failed,
    scoreBefore: analysis.score,
    scoreAfter,
    trace: capTrace(trace),
  };
}

/** Put every item in a heal batch back to the goals it had before. */
export async function undoHeal({ batchId, asApp = false } = {}) {
  const id = batchId || (await store.getValue('heal:last'));
  const nothing = (why) => ({ restored: 0, trace: [traceEntry(why, TRACE_API.kvs(id ? `heal:${id}` : 'heal:last'), id || null, 'skipped')] });
  if (!id) return nothing('Nothing to undo');
  const batch = await store.getValue(`heal:${id}`);
  if (!batch) return nothing('Undo batch already used or expired');
  const results = await jira.mapLimit(batch.items, 5, async ({ key, prevGoalIds, newGoalIds }) => {
    try {
      const current = (await jira.getProperty(key, { asApp })) || {};
      // Remember the undone goal as rejected, so it is not auto-linked again.
      const rejectedGoalIds = [...new Set([...(current.rejectedGoalIds || []), ...(newGoalIds || [])])];
      await jira.setProperty(
        key,
        {
          ...current,
          goalIds: prevGoalIds || [],
          linkedBy: 'human',
          confidence: null,
          reasons: ['Undone by a person'],
          rejectedGoalIds,
          at: nowIso(),
        },
        { asApp }
      );
      return true;
    } catch (err) {
      console.warn(`Undo failed for ${key}`, err.message);
      return false;
    }
  });
  await store.deleteValue(`heal:${id}`);
  if ((await store.getValue('heal:last')) === id) await store.deleteValue('heal:last');
  const restored = results.filter(Boolean).length;
  const sent = await publish({ type: 'undo', batchId: id, restored, keys: batch.items.map((i) => i.key) });
  const trace = batch.items.map(({ key }, i) =>
    results[i]
      ? traceEntry(`Undid the link on ${key}`, TRACE_API.property(key), key)
      : traceEntry(`Could not undo ${key}`, TRACE_API.property(key), key, 'failed'),
  );
  trace.push(realtimeTrace(sent, `Told every open map about the undo (${restored} restored)`, id));
  return { restored, trace: capTrace(trace) };
}

/** A person answered "Does this serve <goal>?" on an item. */
export async function answerQuestion({ key, goalId, accept }) {
  const k = requireKey(key);
  if (!goalId) throw new Error('goalId is required.');
  // Only a "yes" needs the goal to exist; a "no" may reject a goal that was since removed.
  const goal = accept ? (await resolveGoal(goalId)).goal : null;
  const prev = (await jira.getProperty(k)) || {};
  if (accept) {
    await setLink({ key: k, goalIds: [...(prev.goalIds || []), goalId], linkedBy: 'human', reasons: ['Confirmed by a person'] });
  } else {
    const rejectedGoalIds = [...new Set([...(prev.rejectedGoalIds || []), goalId])];
    await jira.setProperty(k, { ...prev, goalIds: prev.goalIds || [], rejectedGoalIds, at: nowIso() });
  }
  const sent = await publish({ type: 'answer', key: k, goalId, goalName: goal?.name || null, accept: !!accept });
  return {
    ok: true,
    trace: [
      traceEntry(accept ? `Linked ${k} to ${goal.name} (confirmed by a person)` : `Recorded "no" for ${k}`, TRACE_API.property(k), k),
      realtimeTrace(sent, 'Told every open map about the answer', k),
    ],
  };
}

export async function linkItem({ key, goalId }) {
  const k = requireKey(key);
  const { goal } = await resolveGoal(goalId);
  const prev = (await jira.getProperty(k)) || {};
  const rejectedGoalIds = (prev.rejectedGoalIds || []).filter((g) => g !== goalId);
  await setLink({
    key: k,
    goalIds: [...(prev.goalIds || []), goalId],
    linkedBy: 'human',
    reasons: ['Linked by a person'],
    extra: { rejectedGoalIds },
  });
  const sent = await publish({ type: 'link', key: k, goalId: goal.id, goalName: goal.name, removed: false });
  return {
    ok: true,
    trace: [traceEntry(`Linked ${k} to ${goal.name}`, TRACE_API.property(k), k), realtimeTrace(sent, 'Told every open map about the link', k)],
  };
}

export async function unlinkItem({ key, goalId }) {
  const k = requireKey(key);
  // No existence check: unlinking a goal that was deleted/archived must still work.
  if (!goalId) throw new Error('goalId is required.');
  const prev = (await jira.getProperty(k)) || {};
  const goalIds = (prev.goalIds || []).filter((g) => g !== goalId);
  const rejectedGoalIds = [...new Set([...(prev.rejectedGoalIds || []), goalId])];
  await setLink({ key: k, goalIds, linkedBy: 'human', reasons: ['Unlinked by a person'], extra: { rejectedGoalIds } });
  const sent = await publish({ type: 'link', key: k, goalId, removed: true });
  return {
    ok: true,
    trace: [traceEntry(`Unlinked ${k} from its goal`, TRACE_API.property(k), k), realtimeTrace(sent, 'Told every open map about the unlink', k)],
  };
}

export async function rescueGoal({ goalId }) {
  const data = await loadData();
  // By id in the merged list (ARIs included); fall back to a KVS name match for Rovo-style input.
  const goal = data.goals.find((g) => g.id === goalId) || (await store.findGoal(goalId));
  if (!goal) throw new Error('Goal not found. It may have been deleted or archived.');
  return rescueDarkGoal(goal, data);
}

/** Build the Epic description (ADF) that shows why Starmap suggested it. */
function suggestionDescription(goal, suggestion) {
  const blocks = [
    jira.adfParagraph(`Suggested by Starmap to move the goal "${goal.name}", which currently has no active work.`),
    jira.adfHeading('Why this'),
    jira.adfBullets(suggestion.reasons?.length ? suggestion.reasons : ['Matches open customer requests']),
  ];
  if (suggestion.evidenceKeys?.length) {
    blocks.push(jira.adfHeading('Customer evidence'), jira.adfBullets(suggestion.evidenceKeys.slice(0, 30)));
  }
  const orgs = (suggestion.topOrgs || []).map((o) => `${o.org} (${o.count})`);
  if (orgs.length) blocks.push(jira.adfHeading('Top organisations'), jira.adfBullets(orgs));
  if (suggestion.similarPastEpic) {
    const p = suggestion.similarPastEpic;
    blocks.push(jira.adfHeading('Similar past epic'), jira.adfParagraph(`${p.key}: ${p.summary}${p.outcome ? ` (${p.outcome})` : ''}`));
  }
  if (suggestion.suggestedOwner) blocks.push(jira.adfParagraph(`Suggested owner: ${suggestion.suggestedOwner}`));
  return jira.adfDoc(blocks);
}

/** Create an Epic for a rescue suggestion, with the evidence in its description. */
export async function createSuggestedEpic({ goalId, suggestion, projectKey }) {
  if (!suggestion?.title) throw new Error('Missing suggestion.');
  const { goal } = await resolveGoal(goalId);
  const project =
    projectKey || (await store.getConfig()).projectKeys?.[0] || (await store.getValue('seed:status'))?.projectKey;
  if (!project) throw new Error('Pick a project to create the epic in.');

  const types = await jira.resolveIssueTypes(project);
  const typeId = types.epicTypeId || types.storyTypeId;
  if (!typeId) throw new Error(`Project ${project} has no Epic or Story issue type you can create.`);

  const created = await jira.createIssue({
    project: { key: project },
    issuetype: { id: typeId },
    summary: String(suggestion.title).slice(0, 250),
    description: suggestionDescription(goal, suggestion),
    labels: ['starmap'],
  });
  await setLink({
    key: created.key,
    goalIds: [goal.id],
    linkedBy: 'human',
    reasons: [`Created from Starmap rescue for "${goal.name}"`, ...(suggestion.reasons || []).slice(0, 3)],
  });
  const sent = await publish({
    type: 'star',
    key: created.key,
    summary: suggestion.title,
    goalId: goal.id,
    goalName: goal.name,
    confidence: 1,
    action: 'created',
  });
  return {
    key: created.key,
    trace: [
      traceEntry(`Created epic ${created.key} "${String(suggestion.title).slice(0, 80)}" in ${project}`, TRACE_API.createIssue, created.key),
      traceEntry(`Linked ${created.key} to ${goal.name}`, TRACE_API.property(created.key), created.key),
      realtimeTrace(sent, 'Told every open map about the new epic', created.key),
    ],
  };
}

export async function whatIf({ dropGoalId }) {
  const { data } = await resolveGoal(dropGoalId, { data: await loadData() });
  return computeWhatIf(data, String(dropGoalId));
}

export async function getIssueContext({ issueKey, accountId }) {
  const key = requireKey(issueKey);
  const data = await ensureItem(await loadData(), key);
  return computeIssueContext(data, key, { accountId });
}

// ---------------------------------------------------------------------------
// Goals, config, projects
// ---------------------------------------------------------------------------

export const listGoals = () => store.listGoals();
export const findGoal = (idOrName) => store.findGoal(idOrName);

export async function saveGoal(goal) {
  const saved = await store.saveGoal(goal);
  await publish({ type: 'goal', goalId: saved.id, goalName: saved.name, removed: false });
  return saved;
}

export async function deleteGoal(id) {
  await store.deleteGoal(id);
  await publish({ type: 'goal', goalId: id, removed: true });
}

export const getConfig = () => store.getConfig();
export const saveConfig = (config) => store.saveConfig(config);
export const listProjects = () => jira.listProjects();

// ---------------------------------------------------------------------------
// Demo seeding (the heavy lifting runs in src/consumer.js)
// ---------------------------------------------------------------------------

const SEED_STALE_MS = 16 * 60 * 1000; // consumer timeout is 15 min

export async function seedDemo({ projectKey, force = false } = {}) {
  if (!projectKey) throw new Error('Pick a project for the demo universe.');
  const status = (await store.getValue('seed:status')) || { state: 'idle' };
  if (status.state === 'running' && Date.now() - Date.parse(status.at || 0) < SEED_STALE_MS) {
    return { started: false, running: true, status, trace: [traceEntry('Demo data is already loading', TRACE_API.kvs('seed:status'), projectKey, 'skipped')] };
  }
  if (status.state === 'done' && status.projectKey === projectKey && !force) {
    // The UI offers "Reseed" by calling again with force:true.
    return {
      started: false,
      alreadySeeded: true,
      status,
      trace: [traceEntry(`Demo data is already loaded in ${projectKey}`, TRACE_API.kvs('seed:status'), projectKey, 'skipped')],
    };
  }
  // Check, as the user, that the project exists and has usable issue types.
  const types = await jira.resolveIssueTypes(projectKey);
  if (!types.storyTypeId) throw new Error(`Project ${projectKey} has no Story or Task issue type.`);

  const jobToken = newId();
  const next = { state: 'running', step: 'queued', done: 0, total: 1, projectKey, at: nowIso(), jobToken };
  await store.setValue('seed:status', next);
  await new Queue({ key: 'seed-queue' }).push([{ body: { projectKey, force: !!force, jobToken } }]);
  await publish({ type: 'seed', ...next });
  return {
    started: true,
    trace: [traceEntry(`Queued the demo data job for ${projectKey}`, TRACE_API.queue, projectKey)],
  };
}

export async function seedStatus() {
  return (await store.getValue('seed:status')) || { state: 'idle', step: null, done: 0, total: 0, projectKey: null };
}

// ---------------------------------------------------------------------------
// Background paths (run as the app)
// ---------------------------------------------------------------------------

// Fields whose change can alter alignment. Anything else (or property-only
// writes, which carry no changelog) is ignored to avoid trigger loops.
const RELEVANT_FIELDS = new Set([
  'summary',
  'description',
  'status',
  'parent',
  'issuetype',
  'Epic Link',
  'IssueParentAssociation',
  'labels',
  'assignee',
]);

export function isRelevantEvent(event) {
  if (!event?.issue?.key) return false;
  if (String(event.eventType || '').includes('created')) return true;
  const items = event.changelog?.items || [];
  return items.some((i) => RELEVANT_FIELDS.has(i.field) || RELEVANT_FIELDS.has(i.fieldId));
}

/** Live trigger: analyse one created/updated item and link it if confident. */
export async function onIssueEvent(event) {
  if (!isRelevantEvent(event)) return { skipped: true };
  const key = event.issue.key;
  // Which Forge trigger fired, so the UI's evidence log can name it.
  const trigger = String(event.eventType || '').includes('created') ? 'avi:jira:created:issue' : 'avi:jira:updated:issue';
  const data = await loadData({ asApp: true });
  if (!data.goals.length) return { skipped: true, reason: 'no goals' };
  await ensureItem(data, key, { asApp: true });

  const analysis = computeAnalysis(data);
  const item = analysis.items.find((it) => it.key === key);
  if (!item) return { skipped: true, reason: 'not an epic or issue' };

  if (item.goalIds.length) {
    const g = data.goals.find((x) => x.id === item.goalIds[0]);
    await publish({
      type: 'star',
      trigger,
      key,
      summary: item.summary,
      goalId: g?.id || item.goalIds[0],
      goalName: g?.name || null,
      confidence: 1,
      reasons: [],
      action: 'linked',
      via: item.via,
      active: item.active,
    });
    return { linked: false, already: true, action: 'linked' };
  }

  const s = item.suggestion;
  // Only ACTIVE work is ever auto-linked; done items just get a quiet refresh.
  if (item.active && s?.goalId && s.action === 'auto') {
    await setLink({ key, goalIds: [s.goalId], linkedBy: 'auto', confidence: s.confidence, reasons: s.reasons, asApp: true });
    // Every automatic link is undoable, exactly like a Heal batch.
    const batchId = newId();
    await store.setValue(`heal:${batchId}`, { at: nowIso(), items: [{ key, prevGoalIds: [], newGoalIds: [s.goalId] }] });
    await store.setValue('heal:last', batchId);
    await publish({
      type: 'star',
      trigger,
      key,
      summary: item.summary,
      goalId: s.goalId,
      goalName: s.goalName,
      confidence: s.confidence,
      reasons: s.reasons || [],
      action: 'auto',
      via: 'direct',
      active: true,
      batchId,
    });
    return { linked: true, action: 'auto', batchId };
  }

  // Not written: 'ask' for active work with a plausible goal, otherwise 'none'.
  const action = item.active && s?.goalId && s.action === 'ask' ? 'ask' : 'none';
  await publish({
    type: 'star',
    trigger,
    key,
    summary: item.summary,
    goalId: action === 'ask' ? s.goalId : null,
    goalName: action === 'ask' ? s.goalName : null,
    confidence: action === 'ask' ? s.confidence ?? null : null,
    reasons: action === 'ask' ? s.reasons || [] : [],
    action,
    via: null,
    active: item.active,
  });
  return { linked: false, action };
}

/** Daily: append today's score and goal states for the time-lapse. */
export async function recordHistorySnapshot() {
  const data = await loadData({ asApp: true });
  const analysis = computeAnalysis(data);
  const history = computeHistory(await store.getHistory(), analysis);
  await store.setHistory(history);
  return { date: history[history.length - 1].date, score: analysis.score };
}
