// Client-side view model helpers. These mirror the engine's derived fields so the
// UI can apply a change optimistically (heal, answer, live star) and animate it
// before the authoritative getStarmap refetch lands.

const DONE = new Set(['done', 'closed', 'resolved', 'cancelled', 'canceled', "won't do"]);
export const isActiveStatus = (s) => !DONE.has(String(s || '').toLowerCase());

// Recompute strays / questions / goal counts / score from analysis.items.
export function recompute(analysis) {
  const items = analysis.items || [];
  const goals = (analysis.goals || []).map((g) => {
    const linked = items.filter((it) => (it.goalIds || []).includes(g.id));
    const active = linked.filter((it) => it.active);
    let state = g.state;
    if (!active.length) state = 'dark';
    else if (state === 'dark') state = 'lit';
    return { ...g, workCount: linked.length, activeCount: active.length, state };
  });
  const activeIssues = items.filter((it) => it.type === 'issue' && it.active);
  const aligned = activeIssues.filter((it) => (it.goalIds || []).length);
  const score = activeIssues.length ? Math.round((aligned.length / activeIssues.length) * 100) : 100;
  const strays = items.filter((it) => it.active && !(it.goalIds || []).length);
  return {
    ...analysis,
    score,
    goals,
    items,
    strays,
    autoFixes: strays.filter((s) => s.suggestion?.action === 'auto'),
    questions: strays.filter((s) => s.suggestion?.action === 'ask'),
    darkGoals: goals.filter((g) => g.state === 'dark'),
    atRiskGoals: goals.filter((g) => g.state === 'atRisk'),
  };
}

// Link items to goals in an analysis (pure). links: [{ key, goalId }]
export function withLinks(analysis, links) {
  const byKey = new Map(links.map((l) => [l.key, l.goalId]));
  const items = analysis.items.map((it) =>
    byKey.has(it.key)
      ? { ...it, goalIds: [byKey.get(it.key)], via: 'direct', suggestion: null }
      : it,
  );
  return recompute({ ...analysis, items });
}

// Unlink: restore the item to a stray, keeping its old suggestion if we have one.
export function withoutLinks(analysis, keys, suggestions = new Map()) {
  const set = new Set(keys);
  const items = analysis.items.map((it) =>
    set.has(it.key) ? { ...it, goalIds: [], via: null, suggestion: suggestions.get(it.key) || it.suggestion || null } : it,
  );
  return recompute({ ...analysis, items });
}

export function addItem(analysis, item) {
  if (analysis.items.some((it) => it.key === item.key)) return withLinks(analysis, item.goalIds.map((g) => ({ key: item.key, goalId: g })));
  return recompute({ ...analysis, items: [...analysis.items, item] });
}

export function subline(analysis) {
  const s = analysis.strays.length;
  const d = analysis.darkGoals.length;
  const r = analysis.atRiskGoals.length;
  return [
    `${s} item${s === 1 ? '' : 's'} not linked to a goal`,
    `${d} goal${d === 1 ? '' : 's'} with no work`,
    `${r} at risk`,
  ].join(' \u00B7 ');
}

// Plain words for goal states (the engine keeps lit / atRisk / dark internally).
export const STATE_LABEL = { lit: 'On track', atRisk: 'At risk', dark: 'No work' };
