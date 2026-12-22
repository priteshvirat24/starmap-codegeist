// Starmap Rovo actions (also exposed as Rovo MCP tools).
//
// Every export here is the handler of one `action` module in manifest.yml
// (src/index.js re-exports this file, so the manifest points at `index.<name>`).
//
// Design rules for every action:
//   * Thin: the real work lives in src/service.js (data loading, writes) and
//     src/engine/* (pure alignment maths). This file only validates inputs,
//     calls them and shapes a SMALL, human-readable answer for the agent.
//   * Never throw. A thrown error shows the user a generic "action failed";
//     returning { error } lets the agent explain what went wrong and what to try.
//   * Small: Rovo caps action responses at 1 MB; we aim for < 20 KB so the
//     model reads every word. Lists are truncated and say how many were left out.
//   * User path: Rovo actions run on behalf of the chatting user, so data is read
//     with the user's own Jira permissions (service.loadData() defaults to asUser).
//
// Handler signature (Forge Rovo actions): (payload, context)
//   payload  -> the action inputs at top level, plus payload.context.jira.{issueKey, projectKey, ...}
//               when the chat was opened from a Jira work item.
//   context  -> Forge invocation context; context.principal.accountId is the user.

import api, { route } from '@forge/api';
import { rescueDarkGoal } from './engine/suggest.js';
import { loadData, heal, getIssueContext, computeAnalysis } from './service.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const MAX_LIST = 10; // max rows per list in a response, keeps answers short
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

/** Round a 0-1 confidence to a whole percentage for humans ("92%"). */
const pct = (n) => (typeof n === 'number' ? `${Math.round(n * 100)}%` : null);

/** Normalise an issue key typed in chat ("scrum-12 " -> "SCRUM-12"). Returns null if it does not look like a key. */
function normaliseKey(raw) {
  const key = String(raw || '').trim().toUpperCase();
  return ISSUE_KEY_RE.test(key) ? key : null;
}

/** The user who is chatting (for "your impact" numbers). Works across context shapes. */
function accountIdOf(context) {
  return context?.principal?.accountId || context?.accountId || null;
}

/** Truncate a list and tell the agent how many items were dropped. */
function capped(list, max = MAX_LIST) {
  return { shown: list.slice(0, max), more: Math.max(0, list.length - max) };
}

/** Turn any thrown error into the { error } shape every action returns. */
function fail(message, err) {
  if (err) console.error(`[starmap/rovo] ${message}`, err);
  const detail = err?.message ? ` (${String(err.message).slice(0, 200)})` : '';
  return { error: `${message}${detail}` };
}

// Site base URL so answers can contain clickable links. Cached per invocation container.
let siteUrlCache = null;
async function siteUrl() {
  if (siteUrlCache) return siteUrlCache;
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
    if (res.ok) siteUrlCache = (await res.json()).baseUrl || null;
  } catch (e) {
    // Links are a nice-to-have; never fail an action because of them.
  }
  return siteUrlCache;
}
const browse = (base, key) => (base && key ? `${base}/browse/${key}` : null);

/**
 * Load data + run the engine once. All actions share this, and it uses the
 * service's rejection-aware analysis, so Rovo never suggests (or heals) a goal
 * a person already rejected for that item: same answers as the Starmap page.
 */
async function loadAnalysis() {
  const data = await loadData({ asApp: false });
  const analysis = computeAnalysis(data);
  return { data, analysis };
}

/**
 * Find a goal by id or by (fuzzy) name. Rovo users type names, not ids:
 * "reduce support load", "Support load", "goal-3" all resolve.
 * Returns { goal } or { candidates } when it is ambiguous / not found.
 */
function resolveGoal(goals, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { candidates: goals.map((g) => g.name) };
  const byId = goals.find((g) => String(g.id).toLowerCase() === q);
  if (byId) return { goal: byId };
  const exact = goals.find((g) => g.name.toLowerCase() === q);
  if (exact) return { goal: exact };
  const contains = goals.filter((g) => g.name.toLowerCase().includes(q) || q.includes(g.name.toLowerCase()));
  if (contains.length === 1) return { goal: contains[0] };
  // Word overlap as a last resort ("support tickets" -> "Reduce support load").
  const words = q.split(/\W+/).filter((w) => w.length > 2);
  const scored = goals
    .map((g) => ({ g, hits: words.filter((w) => g.name.toLowerCase().includes(w)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  if (scored.length && (scored.length === 1 || scored[0].hits > scored[1].hits)) return { goal: scored[0].g };
  const pool = contains.length ? contains : scored.length ? scored.map((s) => s.g) : goals;
  return { candidates: pool.map((g) => g.name) };
}

/** Compact, human-readable goal row. */
function goalRow(g) {
  return {
    name: g.name,
    id: g.id,
    state: g.state, // lit | atRisk | dark
    owner: g.owner || null,
    targetDate: g.targetDate || null,
    activeWork: g.activeCount,
    totalWork: g.workCount,
    lastTouched: g.lastTouched ? String(g.lastTouched).slice(0, 10) : null,
  };
}

/** Compact suggestion (engine output) for chat. */
function suggestionRow(s) {
  if (!s || !s.goalId) return null;
  return {
    goal: s.goalName,
    goalId: s.goalId,
    confidence: pct(s.confidence),
    action: s.action, // auto = Starmap would link it itself, ask = needs a human, none = too weak
    reasons: (s.reasons || []).slice(0, 3),
    alternatives: (s.alternatives || []).map((a) => `${a.goalName} (${pct(a.confidence)})`),
  };
}

const STATE_WORDS = { lit: 'on track (active work)', atRisk: 'at risk (stalled or flagged)', dark: 'no work (no active work serves it)' };

// ---------------------------------------------------------------------------
// 1. getAlignment — "How aligned is our work with our goals?"
// ---------------------------------------------------------------------------
export async function getAlignment(payload = {}, context) {
  try {
    const { data, analysis } = await loadAnalysis();
    const base = await siteUrl();
    if (!analysis.goals.length) {
      return {
        alignmentScore: null,
        message: 'No goals exist in Starmap yet. Open the Starmap page in Jira to create your first goal or load the demo universe.',
      };
    }
    // Optional focus on one project: filter the item lists (goals are company-wide).
    const projectKey = String(payload.projectKey || '').trim().toUpperCase();
    const inScope = (it) => !projectKey || it.key.startsWith(`${projectKey}-`);
    const strays = analysis.strays.filter(inScope).sort((a, b) => (b.suggestion?.confidence || 0) - (a.suggestion?.confidence || 0));
    const top = capped(strays);
    const active = analysis.items.filter((i) => i.type === 'issue' && i.active && inScope(i));
    const aligned = active.filter((i) => i.goalIds.length).length;
    const score = projectKey ? (active.length ? Math.round((aligned / active.length) * 100) : 100) : analysis.score;
    if (projectKey && !analysis.items.some(inScope)) {
      return { error: `Starmap sees no work items in project ${projectKey}. Check the key, your permissions, or the projects Starmap is configured for.` };
    }
    return {
      alignmentScore: `${score}%`,
      scope: projectKey ? `project ${projectKey}` : 'all projects Starmap tracks',
      meaning: `${aligned} of ${active.length} active work items serve a company goal (directly or through their epic).`,
      goals: analysis.goals.map((g) => ({ name: g.name, state: STATE_WORDS[g.state] || g.state, activeWork: g.activeCount })),
      darkGoals: analysis.darkGoals.map((g) => g.name),
      atRiskGoals: analysis.atRiskGoals.map((g) => g.name),
      unlinkedActiveItems: strays.length,
      canAutoFix: analysis.autoFixes.filter(inScope).length,
      needHumanDecision: analysis.questions.filter(inScope).length,
      topStrays: top.shown.map((s) => ({
        key: s.key,
        summary: s.summary,
        link: browse(base, s.key),
        suggestedGoal: s.suggestion?.goalName || null,
        confidence: pct(s.suggestion?.confidence),
        reasons: (s.suggestion?.reasons || []).slice(0, 2),
      })),
      moreStrays: top.more,
      howToFix: [
        analysis.autoFixes.length ? `Run "heal alignment" to link ${analysis.autoFixes.length} items Starmap is confident about (every link is explained and can be undone).` : null,
        analysis.questions.length ? `${analysis.questions.length} items need a human pick: open them in Jira and use the "Why this matters" panel.` : null,
        analysis.darkGoals.length ? `Ask "suggest features for <goal>" to rescue goals with no work: ${analysis.darkGoals.map((g) => g.name).join(', ')}.` : null,
      ].filter(Boolean),
      dataScope: { goals: data.goals.length, epics: data.epics.length, issues: data.issues.length, customerRequests: (data.requests || []).length },
    };
  } catch (err) {
    return fail('Could not load the Starmap alignment', err);
  }
}

// ---------------------------------------------------------------------------
// 2. checkGoalFit — "Does SCRUM-12 serve a goal?" or "Would this new idea fit a goal?"
//    Works for existing items (issueKey) AND for planned work that is not in Jira
//    yet (summary + description), which is what agents use before planning work.
// ---------------------------------------------------------------------------
export async function checkGoalFit(payload = {}, context) {
  try {
    const key = normaliseKey(payload.issueKey) || normaliseKey(payload?.context?.jira?.issueKey);
    const summary = String(payload.summary || '').trim();
    if (!key && !summary) {
      return { error: 'Give me an issue key (like SCRUM-12) or describe the planned work in "summary", and I will check which goal it serves.' };
    }

    const { data, analysis } = await loadAnalysis();
    if (!analysis.goals.length) return { fits: false, message: 'No goals exist in Starmap yet, so nothing can be checked. Create goals on the Starmap page first.' };
    const base = await siteUrl();

    if (key) {
      const item = analysis.items.find((i) => i.key === key);
      if (!item) {
        return { error: `${key} is not in Starmap's view. It may be in a project Starmap is not configured for, or you may not have permission to see it.` };
      }
      const goals = item.goalIds.map((id) => analysis.goals.find((g) => g.id === id)).filter(Boolean);
      return {
        key,
        summary: item.summary,
        link: browse(base, key),
        fits: goals.length > 0,
        servesGoals: goals.map((g) => ({ name: g.name, state: STATE_WORDS[g.state] || g.state })),
        via: item.via === 'epic' ? `inherited from its epic ${item.epicKey}` : item.via === 'direct' ? 'linked directly' : null,
        suggestion: goals.length ? null : suggestionRow(item.suggestion),
        verdict: goals.length
          ? `${key} serves ${goals.map((g) => `"${g.name}"`).join(' and ')}.`
          : item.suggestion?.action === 'none' || !item.suggestion
            ? `${key} does not clearly serve any goal. Consider whether it is needed, or create a goal it serves.`
            : `${key} is not linked yet; it most likely serves "${item.suggestion.goalName}" (${pct(item.suggestion.confidence)}).`,
      };
    }

    // Planned work: score it as a hypothetical new issue (pure, nothing is written).
    const epicKey = normaliseKey(payload.epicKey);
    const probe = {
      key: 'PLANNED-1',
      summary: summary.slice(0, 300),
      description: String(payload.description || '').slice(0, 3000),
      epicKey: epicKey || null,
      goalIds: [],
      status: 'To Do',
      assignee: null,
      updated: new Date().toISOString(),
    };
    const probeAnalysis = computeAnalysis({ ...data, issues: [...data.issues, probe] });
    const probeItem = probeAnalysis.items.find((i) => i.key === 'PLANNED-1');
    if (probeItem.goalIds.length) {
      const goals = probeItem.goalIds.map((id) => probeAnalysis.goals.find((g) => g.id === id)).filter(Boolean);
      return { plannedWork: summary, fits: true, verdict: `Under epic ${epicKey} it would serve ${goals.map((g) => `"${g.name}"`).join(', ')}.` };
    }
    const s = probeItem.suggestion;
    const fits = Boolean(s && s.action !== 'none');
    return {
      plannedWork: summary,
      fits,
      bestGoal: suggestionRow(s),
      verdict: fits
        ? `This work fits "${s.goalName}" (${pct(s.confidence)}). Link it to that goal when you create it.`
        : `This work does not clearly serve any current goal${s?.goalName ? ` (closest: "${s.goalName}", ${pct(s.confidence)})` : ''}. Question whether it should be done now.`,
    };
  } catch (err) {
    return fail('Could not check goal fit', err);
  }
}

// ---------------------------------------------------------------------------
// 3. findDarkGoals — "Which goals have no one working on them?"
// ---------------------------------------------------------------------------
export async function findDarkGoals(payload = {}, context) {
  try {
    const { data, analysis } = await loadAnalysis();
    if (!analysis.goals.length) return { message: 'No goals exist in Starmap yet.' };
    const dark = analysis.darkGoals.map((g) => {
      // One evidence-backed rescue idea per dark goal, so the agent can propose next steps right away.
      let topIdea = null;
      try {
        const rescue = rescueDarkGoal(g, data, { max: 1 });
        const s = rescue.suggestions[0];
        if (s) topIdea = { title: s.title, evidence: `${s.evidenceCount} customer request(s)`, reasons: s.reasons.slice(0, 2) };
      } catch (e) {
        /* rescue is optional */
      }
      return { ...goalRow(g), why: 'No active work items are linked to this goal.', topIdea };
    });
    const includeAtRisk = payload.includeAtRisk === true || String(payload.includeAtRisk).toLowerCase() === 'true';
    const atRisk = analysis.atRiskGoals.map((g) => ({
      ...goalRow(g),
      why: /risk|off.?track/i.test(g.status || '') ? `Goal status is "${g.status}".` : `Work has not moved since ${String(g.lastTouched || '').slice(0, 10)}.`,
    }));
    return {
      summary: `${dark.length} dark goal(s) with nobody working on them, ${atRisk.length} at risk, ${analysis.goals.length - dark.length - atRisk.length} on track.`,
      darkGoals: dark,
      atRiskGoals: includeAtRisk ? atRisk : `${atRisk.length} (ask with includeAtRisk=true for details)`,
      nextStep: dark.length ? 'Ask "suggest features for <goal name>" to get evidence-backed epics that would light a dark goal.' : 'Every goal has active work.',
    };
  } catch (err) {
    return fail('Could not find dark goals', err);
  }
}

// ---------------------------------------------------------------------------
// 4. suggestFeatures — "Suggest features for 'Reduce support load'"
// ---------------------------------------------------------------------------
export async function suggestFeatures(payload = {}, context) {
  try {
    const query = String(payload.goal || '').trim();
    if (!query) return { error: 'Tell me which goal (name or id), for example "Reduce support load".' };
    const { data, analysis } = await loadAnalysis();
    if (!analysis.goals.length) return { error: 'No goals exist in Starmap yet.' };
    const { goal, candidates } = resolveGoal(analysis.goals, query);
    if (!goal) return { error: `No goal matches "${query}".`, knownGoals: (candidates || []).slice(0, 15) };
    const base = await siteUrl();

    // Engine call on already-loaded data (same function the service's rescueGoal uses).
    const rescue = rescueDarkGoal(goal, data, { max: 3 });
    return {
      goal: goal.name,
      goalState: STATE_WORDS[goal.state] || goal.state,
      activeWork: goal.activeCount,
      suggestions: rescue.suggestions.map((s) => ({
        title: s.title,
        evidenceCount: s.evidenceCount,
        evidence: s.evidenceKeys.slice(0, 5).map((k) => ({ key: k, link: browse(base, k) })),
        topCustomers: s.topOrgs.map((o) => `${o.org} (${o.count})`),
        similarPastEpic: s.similarPastEpic ? `${s.similarPastEpic.key}: ${s.similarPastEpic.summary}${s.similarPastEpic.outcome ? ` (${s.similarPastEpic.outcome})` : ''}` : null,
        suggestedOwner: s.suggestedOwner,
        reasons: s.reasons,
      })),
      message: rescue.suggestions.length
        ? 'Each idea is backed by real customer requests. The Starmap page can create any of them as an epic linked to this goal.'
        : 'No customer requests match this goal yet, so there is no evidence to suggest features from. Check the goal description or add customer-request labels.',
    };
  } catch (err) {
    return fail('Could not suggest features', err);
  }
}

// ---------------------------------------------------------------------------
// 5. explainIssue — "Why does SCRUM-12 matter?"
// ---------------------------------------------------------------------------
export async function explainIssue(payload = {}, context) {
  try {
    const key = normaliseKey(payload.issueKey) || normaliseKey(payload?.context?.jira?.issueKey);
    if (!key) return { error: 'Give me a Jira issue key such as SCRUM-12.' };
    const ctx = await getIssueContext({ issueKey: key, accountId: accountIdOf(context) });
    if (!ctx || ctx.error) return { error: ctx?.error?.message || `Could not load ${key}.` };
    const base = await siteUrl();
    const g = ctx.goal;
    const chain = [key];
    if (ctx.epic && ctx.via === 'epic') chain.push(`${ctx.epic.key} ${ctx.epic.summary}`);
    if (g) chain.push(`Goal: ${g.name}`);
    return {
      key,
      summary: ctx.item?.summary || null,
      link: browse(base, key),
      servesGoal: g ? { name: g.name, owner: g.owner || null, state: STATE_WORDS[g.state] || g.state || null, targetDate: g.targetDate || null } : null,
      chain: chain.join(' -> '),
      via: ctx.via || null,
      goalProgress: ctx.goalWork ? `${ctx.goalWork.active} active of ${ctx.goalWork.total} linked items` : null,
      customersWaiting: ctx.waitingRequests ?? 0,
      suggestion: g ? null : suggestionRow(ctx.suggestion),
      yourImpact: ctx.myImpact ? `Your ${ctx.myImpact.ticketsThisMonth} ticket(s) this month moved ${ctx.myImpact.goalsMoved} company goal(s).` : null,
      explanation: g
        ? `${key} matters because it moves "${g.name}"${ctx.waitingRequests ? `, and ${ctx.waitingRequests} customer request(s) are waiting on that goal` : ''}.`
        : ctx.suggestion?.goalName
          ? `${key} is not linked to a goal yet. It most likely serves "${ctx.suggestion.goalName}" (${pct(ctx.suggestion.confidence)}).`
          : `${key} is not linked to any goal and Starmap found no strong match.`,
    };
  } catch (err) {
    return fail('Could not explain this issue', err);
  }
}

// ---------------------------------------------------------------------------
// 6. healAlignment — link stray work to goals. This WRITES data, so:
//    confirm !== true -> refuse, but return a preview of what would change so the
//                        agent can show it and ask the user.
//    confirm === true -> apply; returns a batchId. Undo lives on the Starmap page
//                        (and in each work item's "Why this matters" panel).
// ---------------------------------------------------------------------------
export async function healAlignment(payload = {}, context) {
  try {
    const { analysis } = await loadAnalysis();
    const candidates = analysis.autoFixes;
    if (!candidates.length) {
      return { applied: 0, message: 'Nothing to heal: no unlinked work items have a confident goal match. Items that need a human choice can be linked from their "Why this matters" panel.' };
    }

    const preview = capped(candidates);
    const previewRows = preview.shown.map((s) => ({
      key: s.key,
      summary: s.summary,
      goal: s.suggestion.goalName,
      confidence: pct(s.suggestion.confidence),
      reasons: s.suggestion.reasons.slice(0, 2),
    }));

    if (payload.confirm !== true) {
      return {
        applied: 0,
        needsConfirmation: true,
        wouldLink: candidates.length,
        scoreNow: `${analysis.score}%`,
        preview: previewRows,
        morePreview: preview.more,
        message: `Nothing was changed. This would link ${candidates.length} work item(s) to goals. Show the user this list and ask them to confirm; only then call heal-alignment again with confirm=true. Every link records its reasons and can be undone.`,
      };
    }

    // No keys: heal() applies exactly the rejection-aware autoFixes previewed above
    // (same computeAnalysis), never 'ask' items.
    const res = await heal();
    if (!res || res.error) return { error: res?.error?.message || 'Heal failed.' };
    const linked = capped(res.applied || []);
    return {
      applied: (res.applied || []).length,
      batchId: res.batchId,
      score: `${res.scoreBefore}% -> ${res.scoreAfter}%`,
      linked: linked.shown.map((a) => ({ key: a.key, goal: a.goalName, confidence: pct(a.confidence), reasons: (a.reasons || []).slice(0, 2) })),
      moreLinked: linked.more,
      message: `Linked ${(res.applied || []).length} work item(s). Alignment went from ${res.scoreBefore}% to ${res.scoreAfter}%. To reverse it, use Undo on the Starmap page or in any item's "Why this matters" panel.`,
    };
  } catch (err) {
    return fail('Could not heal alignment', err);
  }
}
