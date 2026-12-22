// Starmap alignment engine. Pure functions: data in, analysis out.
//
// Input shape (all dates ISO strings):
//   goals:    [{ id, name, description, status, owner, targetDate }]
//   epics:    [{ key, summary, description, goalIds: [], status, updated }]
//   issues:   [{ key, summary, description, epicKey, goalIds: [], status, assignee, updated }]
//   requests: [{ key, summary, description, org, status, created }]   (customer / JSM tickets)

import { Corpus } from './text.js';

export const AUTO_THRESHOLD = 0.75; // link it ourselves (with Undo)
export const ASK_THRESHOLD = 0.4; // ask a human on the issue
const MIN_MARGIN = 0.15; // best goal must beat the runner-up by this much to auto-link
const STALE_DAYS = 14;
// Text confidence saturates smoothly with cosine similarity. TF-IDF cosine between
// a one-line work item and a paragraph-long goal rarely tops ~0.4, so the curve
// reaches the auto threshold around 0.19 ("most of this item's telling words are
// the goal's words") and stays below 0.95: text alone is never certainty.
const TEXT_SCALE = 0.12;
const TEXT_CAP = 0.95;
export const textConfidence = (sim) => TEXT_CAP * (1 - Math.exp(-Math.max(0, sim) / TEXT_SCALE));

const DONE = new Set(['done', 'closed', 'resolved', 'cancelled', 'canceled', "won't do"]);
export const isActive = (item) => !DONE.has(String(item.status || '').toLowerCase());

function goalDocText(goal, epics) {
  // A goal "learns" vocabulary from work already linked to it, so every accepted
  // link (human or automatic) makes the next suggestion better.
  const linkedEpics = epics.filter((e) => (e.goalIds || []).includes(goal.id));
  return [goal.name, goal.name, goal.description, ...linkedEpics.map((e) => e.summary)].join(' ');
}

function itemText(item) {
  return [item.summary, item.summary, item.description].join(' ');
}

// Which goals does an item serve right now, and how?
export function effectiveGoals(item, epicByKey) {
  if (item.goalIds && item.goalIds.length) return { goalIds: item.goalIds, via: 'direct' };
  const epic = item.epicKey && epicByKey.get(item.epicKey);
  if (epic && epic.goalIds && epic.goalIds.length) {
    // A child can opt out of a goal it would inherit: rejected goals are dropped.
    const rejected = new Set(item.rejectedGoalIds || []);
    const inherited = epic.goalIds.filter((g) => !rejected.has(g));
    if (inherited.length) return { goalIds: inherited, via: 'epic', epicKey: epic.key };
  }
  return { goalIds: [], via: null };
}

function voteShare(items, epicByKey) {
  const votes = new Map();
  let voters = 0;
  for (const it of items) {
    const eff = effectiveGoals(it, epicByKey);
    if (!eff.goalIds.length) continue;
    voters++;
    for (const g of eff.goalIds) votes.set(g, (votes.get(g) || 0) + 1);
  }
  return { votes, voters };
}

function daysBetween(a, b) {
  return Math.abs(new Date(a) - new Date(b)) / 86400000;
}

export function analyze(data = {}, { now = new Date().toISOString() } = {}) {
  const goals = data.goals || [];
  const epics = data.epics || [];
  const issues = data.issues || [];
  const epicByKey = new Map(epics.map((e) => [e.key, e]));
  const goalById = new Map(goals.map((g) => [g.id, g]));

  const corpus = new Corpus();
  for (const g of goals) corpus.add(`goal:${g.id}`, goalDocText(g, epics));
  for (const e of epics) corpus.add(`item:${e.key}`, itemText(e));
  for (const i of issues) corpus.add(`item:${i.key}`, itemText(i));

  const childrenByEpic = new Map();
  for (const i of issues) {
    if (!i.epicKey) continue;
    if (!childrenByEpic.has(i.epicKey)) childrenByEpic.set(i.epicKey, []);
    childrenByEpic.get(i.epicKey).push(i);
  }

  const items = [];
  const consider = [...epics.map((e) => ({ ...e, type: 'epic' })), ...issues.map((i) => ({ ...i, type: 'issue' }))];

  for (const item of consider) {
    const eff = effectiveGoals(item, epicByKey);
    const entry = { key: item.key, type: item.type, summary: item.summary, active: isActive(item), ...eff, suggestion: null };
    if (!eff.goalIds.length && goals.length) entry.suggestion = suggestGoal(item);
    items.push(entry);
  }

  function suggestGoal(item) {
    // Structural signal: what do this item's neighbours serve?
    let neighbours = [];
    let neighbourLabel = '';
    if (item.type === 'issue' && item.epicKey) {
      neighbours = (childrenByEpic.get(item.epicKey) || []).filter((s) => s.key !== item.key);
      neighbourLabel = `sibling issues in ${item.epicKey}`;
    } else if (item.type === 'epic') {
      neighbours = childrenByEpic.get(item.key) || [];
      neighbourLabel = `issues in this epic`;
    }
    const { votes, voters } = voteShare(neighbours, epicByKey);

    const scored = goals.map((g) => {
      const sim = corpus.similarity(`item:${item.key}`, `goal:${g.id}`);
      const textConf = textConfidence(sim.score);
      const share = voters ? (votes.get(g.id) || 0) / voters : 0;
      const structConf = share * 0.9;
      const confidence = 1 - (1 - textConf) * (1 - structConf);
      const reasons = [];
      if (sim.shared.length) reasons.push(`Shares ${sim.shared.slice(0, 3).map((t) => `"${t}"`).join(', ')} with this goal`);
      if (share > 0) reasons.push(`${votes.get(g.id)} of ${voters} ${neighbourLabel} already serve this goal`);
      return { goalId: g.id, goalName: g.name, confidence: Math.round(confidence * 100) / 100, reasons };
    });
    scored.sort((a, b) => b.confidence - a.confidence);
    const best = scored[0];
    const runnerUp = scored[1];
    if (!best || best.confidence < ASK_THRESHOLD) return { ...(best || {}), action: 'none' };
    const margin = runnerUp ? best.confidence - runnerUp.confidence : 1;
    let action = best.confidence >= AUTO_THRESHOLD ? 'auto' : 'ask';
    if (action === 'auto' && margin < MIN_MARGIN) {
      action = 'ask';
      best.reasons = [...best.reasons, `Close call with "${runnerUp.goalName}", so asking instead of linking`];
    }
    return { ...best, action, alternatives: scored.slice(1, 3).filter((s) => s.confidence >= ASK_THRESHOLD) };
  }

  // Goal states: lit (healthy), atRisk (work stalled or flagged), dark (no active work).
  const goalStats = goals.map((g) => {
    const linked = items.filter((it) => it.goalIds.includes(g.id));
    const active = linked.filter((it) => it.active);
    const source = [...epics, ...issues];
    const lastTouched = active
      .map((it) => source.find((s) => s.key === it.key)?.updated)
      .filter(Boolean)
      .sort()
      .pop();
    let state = 'lit';
    if (!active.length) state = 'dark';
    else if (/risk|off.?track/i.test(g.status || '') || (lastTouched && daysBetween(now, lastTouched) > STALE_DAYS)) state = 'atRisk';
    return { ...g, workCount: linked.length, activeCount: active.length, lastTouched: lastTouched || null, state };
  });

  const activeIssues = items.filter((it) => it.type === 'issue' && it.active);
  const alignedActive = activeIssues.filter((it) => it.goalIds.length);
  const score = activeIssues.length ? alignedActive.length / activeIssues.length : 1;

  const strays = items.filter((it) => it.active && !it.goalIds.length);
  return {
    score: Math.round(score * 100),
    goals: goalStats,
    items,
    strays,
    autoFixes: strays.filter((s) => s.suggestion?.action === 'auto'),
    questions: strays.filter((s) => s.suggestion?.action === 'ask'),
    darkGoals: goalStats.filter((g) => g.state === 'dark'),
    atRiskGoals: goalStats.filter((g) => g.state === 'atRisk'),
    goalById,
  };
}

// Apply links (auto-fixes or accepted questions) to a copy of the data, so the
// UI can preview "after" (score count-up, stars flying) before anything is written.
export function applyLinks(data, links) {
  const next = structuredClone(data || {});
  next.epics = next.epics || [];
  next.issues = next.issues || [];
  const byKey = new Map([...next.epics, ...next.issues].map((x) => [x.key, x]));
  for (const { key, goalId } of links || []) {
    const it = byKey.get(key);
    if (it && !(it.goalIds || []).includes(goalId)) it.goalIds = [...(it.goalIds || []), goalId];
  }
  return next;
}
