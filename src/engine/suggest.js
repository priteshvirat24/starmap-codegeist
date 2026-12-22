// Dark-star rescue: for a goal with no active work, propose features backed by
// evidence (customer requests, similar past epics, who has solved this before).

import { Corpus, tokenize } from './text.js';
import { isActive } from './align.js';

// A customer request counts as evidence for a goal when it is at least this similar
// to it AND closer to it than to any other goal (so "app crashes on load" is
// evidence for the mobile goal, not for "Reduce support load").
const MATCH = 0.05;
const MIN_CLUSTER = 2; // a single request is an anecdote, not a feature
const TITLE_STOP = new Set(['the', 'and', 'for', 'with', 'not', 'can', 'cannot', 'when', 'our', 'your', 'from', 'into', 'after', 'before', 'still', 'again', 'does', 'doesn', 'don', 'isn', 'please', 'help', 'need', 'want', 'how', 'why', 'what', 'unable', 'issue', 'error', 'problem']);

function words(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !TITLE_STOP.has(w));
}

// The most common adjacent word pair across a cluster makes a readable title ("refund status").
function titleFor(requests, fallbackTerm) {
  const pairs = new Map();
  for (const r of requests) {
    const w = words(r.summary);
    for (let i = 0; i < w.length - 1; i++) {
      const p = `${w[i]} ${w[i + 1]}`;
      pairs.set(p, (pairs.get(p) || 0) + 1);
    }
  }
  const top = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0];
  const phrase = top && top[1] > 1 ? top[0] : fallbackTerm;
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

export function rescueDarkGoal(goal, data = {}, { max = 3 } = {}) {
  if (!goal) return { goalId: null, goalName: null, suggestions: [] };
  const requests = data.requests || [];
  const epics = data.epics || [];

  const corpus = new Corpus();
  corpus.add('goal', [goal.name, goal.name, goal.description].join(' '));
  for (const r of requests) corpus.add(`req:${r.key}`, [r.summary, r.description].join(' '));
  for (const e of epics) corpus.add(`epic:${e.key}`, [e.summary, e.description].join(' '));

  const goals = (data.goals || []).some((g) => g.id === goal.id) ? data.goals : [...(data.goals || []), goal];
  for (const g of goals) if (g.id !== goal.id) corpus.add(`other:${g.id}`, [g.name, g.name, g.description].join(' '));

  // 1. Evidence: customer requests that speak to this goal more than to any other.
  const evidence = requests
    .map((r) => {
      const sim = corpus.similarity(`req:${r.key}`, 'goal');
      const rival = Math.max(0, ...goals.filter((g) => g.id !== goal.id).map((g) => corpus.similarity(`req:${r.key}`, `other:${g.id}`).score));
      return { r, sim, rival };
    })
    .filter((x) => x.sim.score >= MATCH && x.sim.score >= x.rival)
    .sort((a, b) => b.sim.score - a.sim.score);

  // 2. Cluster the evidence into themes by greedy set cover over request-summary
  // terms: repeatedly take the term that covers the most unclustered requests.
  // Terms from the goal's own name ("support", "load") describe the goal, not a theme.
  const nameTerms = new Set(tokenize(goal.name));
  const termsOf = new Map(evidence.map(({ r }) => [r.key, new Set(tokenize(r.summary).filter((t) => !nameTerms.has(t)))]));
  let left = evidence.map((x) => x.r);
  const sorted = [];
  while (left.length && sorted.length < max) {
    const cover = new Map();
    for (const r of left) for (const t of termsOf.get(r.key)) cover.set(t, (cover.get(t) || 0) + 1);
    const best = [...cover.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (!best || best[1] < MIN_CLUSTER) break;
    const [anchor] = best;
    sorted.push([anchor, left.filter((r) => termsOf.get(r.key).has(anchor))]);
    left = left.filter((r) => !termsOf.get(r.key).has(anchor));
  }

  const suggestions = sorted.map(([anchor, reqs]) => {
    const orgCounts = new Map();
    for (const r of reqs) if (r.org) orgCounts.set(r.org, (orgCounts.get(r.org) || 0) + 1);
    const topOrgs = [...orgCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([org, count]) => ({ org, count }));
    const title = titleFor(reqs, anchor);

    // A similar finished epic is proof this kind of work has moved the needle before.
    corpus.add('candidate', `${title} ${reqs.map((r) => r.summary).join(' ')}`);
    const past = epics
      .filter((e) => !isActive(e))
      .map((e) => ({ e, s: corpus.similarity(`epic:${e.key}`, 'candidate').score }))
      .sort((a, b) => b.s - a.s)[0];

    // Whoever resolved the most matching requests is the natural owner.
    const resolvers = new Map();
    for (const r of reqs) if (r.resolvedBy) resolvers.set(r.resolvedBy, (resolvers.get(r.resolvedBy) || 0) + 1);
    const owner = [...resolvers.entries()].sort((a, b) => b[1] - a[1])[0];

    const reasons = [`${reqs.length} customer request${reqs.length === 1 ? ' mentions' : 's mention'} this`];
    if (topOrgs[0]) reasons.push(`${topOrgs[0].org} raised it ${topOrgs[0].count} time${topOrgs[0].count === 1 ? '' : 's'}`);
    const pastOk = past && past.s > 0.1;
    if (pastOk) reasons.push(`Similar past epic ${past.e.key}: ${past.e.summary}${past.e.outcome ? ` (${past.e.outcome})` : ''}`);
    if (owner) reasons.push(`Suggested owner ${owner[0]} resolved ${owner[1]} of these`);

    return {
      title,
      goalId: goal.id,
      evidenceCount: reqs.length,
      evidenceKeys: reqs.map((r) => r.key),
      topOrgs,
      similarPastEpic: pastOk ? { key: past.e.key, summary: past.e.summary, outcome: past.e.outcome || null } : null,
      suggestedOwner: owner ? owner[0] : null,
      reasons,
    };
  });

  return { goalId: goal.id, goalName: goal.name, suggestions };
}
