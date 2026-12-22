import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { stem, tokenize, Corpus } from '../src/engine/text.js';
import { analyze, applyLinks, effectiveGoals, isActive, AUTO_THRESHOLD, ASK_THRESHOLD } from '../src/engine/align.js';
import { rescueDarkGoal } from '../src/engine/suggest.js';
import { DEMO, DEMO_NOW, DEMO_HISTORY } from '../src/data/demoUniverse.js';

const now = DEMO_NOW;
const toLinks = (fixes) => fixes.map((f) => ({ key: f.key, goalId: f.suggestion.goalId }));
const byKey = (analysis, key) => analysis.items.find((it) => it.key === key);

describe('text', () => {
  test('stem joins inflections and leaves tricky words alone', () => {
    assert.equal(stem('refunds'), 'refund');
    assert.equal(stem('refunded'), 'refund');
    assert.equal(stem('refunding'), 'refund');
    assert.equal(stem('shipping'), 'ship');
    assert.equal(stem('shipped'), 'ship');
    assert.equal(stem('ships'), 'ship');
    assert.equal(stem('stories'), 'story');
    assert.equal(stem('boxes'), 'box');
    assert.equal(stem('status'), 'status');
    assert.equal(stem('speed'), 'speed');
    assert.equal(stem('address'), 'address');
  });

  test('tokenize lowercases, drops stopwords, numbers and short words', () => {
    assert.deepEqual(tokenize('Fix the Refund status for 30 orders!'), ['refund', 'status', 'order']);
    assert.deepEqual(tokenize(''), []);
    assert.deepEqual(tokenize(null), []);
    assert.deepEqual(tokenize('self-serve refunds'), ['self', 'serve', 'refund']);
  });

  test('Corpus similarity explains itself with shared terms, rarest first', () => {
    const c = new Corpus();
    c.add('goal', 'Shoppers self-serve a refund and track an order');
    c.add('a', 'Refund status page for shoppers');
    c.add('b', 'Upgrade office printer drivers');
    c.add('c', 'Shoppers browse the catalog');
    const hit = c.similarity('a', 'goal');
    const miss = c.similarity('b', 'goal');
    assert.ok(hit.score > 0 && hit.score <= 1);
    assert.equal(miss.score, 0);
    assert.deepEqual(miss.shared, []);
    assert.ok(hit.shared.includes('refund'));
    // "refund" is rarer in the corpus than "shopper", so it explains more of the match.
    assert.ok(hit.shared.indexOf('refund') < hit.shared.indexOf('shopper'));
    assert.deepEqual(c.similarity('a', 'missing'), { score: 0, shared: [] });
  });
});

describe('analyze on the demo universe', () => {
  const a = analyze(DEMO, { now });

  test('score starts in the 55-62% band', () => {
    assert.ok(a.score >= 55 && a.score <= 62, `score ${a.score}`);
  });

  test('goal states: support dark, mobile at risk, checkout and reliability lit', () => {
    const state = Object.fromEntries(a.goals.map((g) => [g.id, g.state]));
    assert.deepEqual(state, { 'g-checkout': 'lit', 'g-support': 'dark', 'g-mobile': 'atRisk', 'g-reliability': 'lit' });
    assert.deepEqual(a.darkGoals.map((g) => g.id), ['g-support']);
    assert.deepEqual(a.atRiskGoals.map((g) => g.id), ['g-mobile']);
    const support = a.goals.find((g) => g.id === 'g-support');
    assert.equal(support.activeCount, 0);
    assert.ok(support.workCount > 0, 'finished support epics still count as (inactive) work');
  });

  test('auto-heal lifts the score to 88-93%', () => {
    assert.ok(a.autoFixes.length >= 10, `autoFixes ${a.autoFixes.length}`);
    for (const f of a.autoFixes) {
      assert.ok(f.suggestion.confidence >= AUTO_THRESHOLD);
      assert.ok(f.suggestion.reasons.length > 0, `${f.key} has reasons`);
    }
    const after = analyze(applyLinks(DEMO, toLinks(a.autoFixes)), { now });
    assert.ok(after.score >= 88 && after.score <= 93, `after ${after.score}`);
    assert.equal(after.autoFixes.length, 0);
  });

  test('questions: 2-5 items, each above the ask threshold', () => {
    assert.ok(a.questions.length >= 2 && a.questions.length <= 5, `questions ${a.questions.length}`);
    for (const q of a.questions) assert.ok(q.suggestion.confidence >= ASK_THRESHOLD);
  });

  test('unrelated work gets no suggestion', () => {
    for (const key of ['IS-46', 'IS-47', 'IS-48']) assert.equal(byKey(a, key).suggestion.action, 'none', key);
    assert.equal(a.strays.filter((s) => s.suggestion?.action === 'none').length, 3);
  });

  test('sibling votes heal strays in an unlinked epic, with a readable reason', () => {
    const it = byKey(a, 'IS-30');
    assert.equal(it.suggestion.action, 'auto');
    assert.equal(it.suggestion.goalId, 'g-reliability');
    assert.ok(it.suggestion.reasons.some((r) => /2 of 2 sibling issues in EP-8/.test(r)));
  });

  test('epic children inherit the epic goal (via: epic)', () => {
    const child = byKey(a, 'IS-1');
    assert.equal(child.via, 'epic');
    assert.equal(child.epicKey, 'EP-1');
    assert.deepEqual(child.goalIds, ['g-checkout']);
    assert.equal(child.suggestion, null);
    assert.equal(byKey(a, 'IS-33').via, 'direct');
  });

  test('every stray has a human-readable explanation', () => {
    for (const s of a.strays) {
      if (s.suggestion.action === 'none') continue;
      assert.ok(s.suggestion.goalName);
      for (const r of s.suggestion.reasons) assert.match(r, /^[A-Z0-9].{8,}/);
    }
  });
});

describe('decision rules', () => {
  const goals = [
    { id: 'g-a', name: 'Faster checkout payments', description: 'Express wallet payment at checkout.' },
    { id: 'g-b', name: 'Mobile app checkout payments', description: 'Wallet payment at checkout in the mobile app.' },
  ];

  test('a close call between two goals is downgraded from auto to ask', () => {
    const data = {
      goals,
      epics: [],
      issues: [{ key: 'X-1', summary: 'Wallet payment at checkout', description: 'Wallet payment checkout', goalIds: [], status: 'To Do' }],
    };
    const s = byKey(analyze(data, { now }), 'X-1').suggestion;
    assert.ok(s.confidence >= AUTO_THRESHOLD, `confidence ${s.confidence}`);
    assert.equal(s.action, 'ask');
    assert.ok(s.reasons.some((r) => /Close call with/.test(r)));
    assert.ok(s.alternatives.length >= 1);
  });

  test('a clear winner is linked automatically', () => {
    const data = {
      goals: [
        { id: 'g-a', name: 'Express wallet checkout', description: 'Express wallet payment at checkout.' },
        { id: 'g-c', name: 'Platform uptime', description: 'Monitoring, alerting and failover.' },
      ],
      epics: [],
      issues: [{ key: 'X-2', summary: 'Express wallet payment at checkout', description: '', goalIds: [], status: 'To Do' }],
    };
    assert.equal(byKey(analyze(data, { now }), 'X-2').suggestion.action, 'auto');
  });

  test('effectiveGoals prefers direct links over the epic', () => {
    const epics = new Map([['E-1', { key: 'E-1', goalIds: ['g-a'] }]]);
    assert.deepEqual(effectiveGoals({ goalIds: ['g-b'], epicKey: 'E-1' }, epics), { goalIds: ['g-b'], via: 'direct' });
    assert.deepEqual(effectiveGoals({ goalIds: [], epicKey: 'E-1' }, epics), { goalIds: ['g-a'], via: 'epic', epicKey: 'E-1' });
    assert.deepEqual(effectiveGoals({ goalIds: [], epicKey: 'E-9' }, epics), { goalIds: [], via: null });
  });

  test('isActive treats done-like statuses as finished', () => {
    assert.equal(isActive({ status: 'Done' }), false);
    assert.equal(isActive({ status: "Won't Do" }), false);
    assert.equal(isActive({ status: 'In Progress' }), true);
    assert.equal(isActive({}), true);
  });
});

describe('applyLinks', () => {
  test('is pure: returns new data and never mutates the input', () => {
    const before = JSON.stringify(DEMO);
    const next = applyLinks(DEMO, [{ key: 'IS-35', goalId: 'g-checkout' }, { key: 'NOPE-1', goalId: 'g-checkout' }]);
    assert.equal(JSON.stringify(DEMO), before);
    assert.notEqual(next, DEMO);
    assert.deepEqual(next.issues.find((i) => i.key === 'IS-35').goalIds, ['g-checkout']);
    assert.deepEqual(DEMO.issues.find((i) => i.key === 'IS-35').goalIds, []);
  });

  test('does not duplicate an existing link', () => {
    const next = applyLinks(DEMO, [{ key: 'IS-33', goalId: 'g-checkout' }]);
    assert.deepEqual(next.issues.find((i) => i.key === 'IS-33').goalIds, ['g-checkout']);
  });
});

describe('rescueDarkGoal', () => {
  const support = DEMO.goals.find((g) => g.id === 'g-support');
  const r = rescueDarkGoal(support, DEMO);

  test('returns 2-3 evidence-backed suggestions with the contract shape', () => {
    assert.equal(r.goalId, 'g-support');
    assert.equal(r.goalName, support.name);
    assert.ok(r.suggestions.length >= 2 && r.suggestions.length <= 3);
    for (const s of r.suggestions) {
      assert.match(s.title, /^[A-Z][a-z]+( [a-z]+)*$/, `readable title: ${s.title}`);
      assert.ok(s.evidenceCount >= 2);
      assert.equal(s.evidenceKeys.length, s.evidenceCount);
      assert.ok(s.topOrgs.length >= 1 && s.topOrgs[0].org && s.topOrgs[0].count >= 1);
      assert.ok(Array.isArray(s.reasons) && s.reasons.length >= 2);
      assert.ok(s.similarPastEpic === null || (s.similarPastEpic.key && s.similarPastEpic.summary));
    }
    // Strongest theme first.
    const counts = r.suggestions.map((s) => s.evidenceCount);
    assert.deepEqual(counts, [...counts].sort((x, y) => y - x));
  });

  test('finds the refund and order-tracking themes with past-epic proof', () => {
    const titles = r.suggestions.map((s) => s.title.toLowerCase());
    assert.ok(titles.some((t) => t.includes('refund')), titles.join(', '));
    assert.ok(titles.some((t) => t.includes('order') || t.includes('track')), titles.join(', '));
    const refund = r.suggestions.find((s) => s.title.toLowerCase().includes('refund'));
    assert.equal(refund.similarPastEpic.key, 'EP-6');
    assert.equal(refund.similarPastEpic.outcome, 'Cut refund tickets 18%');
    assert.ok(refund.suggestedOwner);
  });

  test('evidence is only requests that fit this goal best (no checkout or mobile asks)', () => {
    const keys = new Set(r.suggestions.flatMap((s) => s.evidenceKeys));
    for (const k of ['RQ-26', 'RQ-30', 'RQ-33', 'RQ-35']) assert.ok(!keys.has(k), k);
  });
});

describe('empty and partial inputs never throw', () => {
  test('no goals', () => {
    const a = analyze({ goals: [], epics: DEMO.epics, issues: DEMO.issues }, { now });
    assert.equal(a.goals.length, 0);
    assert.ok(a.strays.length > 0);
    assert.equal(a.autoFixes.length, 0);
    assert.equal(a.questions.length, 0);
  });

  test('no issues', () => {
    const a = analyze({ goals: DEMO.goals, epics: [], issues: [] }, { now });
    assert.equal(a.score, 100);
    assert.equal(a.darkGoals.length, DEMO.goals.length);
  });

  test('completely empty or missing data', () => {
    assert.doesNotThrow(() => analyze({}, { now }));
    assert.doesNotThrow(() => analyze(undefined, { now }));
    assert.doesNotThrow(() => applyLinks({}, []));
    assert.deepEqual(rescueDarkGoal({ id: 'g', name: 'Goal', description: '' }, {}).suggestions, []);
    assert.deepEqual(rescueDarkGoal(null, DEMO).suggestions, []);
  });
});

describe('demo history', () => {
  test('90 daily entries ending today, ~80% down to ~58%, support goes dark', () => {
    assert.equal(DEMO_HISTORY.length, 90);
    assert.equal(DEMO_HISTORY.at(-1).date, DEMO_NOW.slice(0, 10));
    assert.ok(DEMO_HISTORY[0].score >= 76 && DEMO_HISTORY[0].score <= 84);
    assert.ok(Math.abs(DEMO_HISTORY.at(-1).score - 58) <= 2);
    assert.equal(DEMO_HISTORY[0].goals['g-support'], 'lit');
    assert.equal(DEMO_HISTORY.at(-1).goals['g-support'], 'dark');
    assert.equal(DEMO_HISTORY.at(-1).goals['g-mobile'], 'atRisk');
  });
});

// Orchestrator: a child that rejected its epic's goal must not inherit it.
import { test as orchTest } from 'node:test';
import orchAssert from 'node:assert/strict';
import { effectiveGoals as orchEffective } from '../src/engine/align.js';
orchTest('effectiveGoals drops inherited goals the child rejected', () => {
  const epics = new Map([['EP-1', { key: 'EP-1', goalIds: ['g-a', 'g-b'] }]]);
  orchAssert.deepEqual(orchEffective({ epicKey: 'EP-1', goalIds: [], rejectedGoalIds: ['g-a'] }, epics).goalIds, ['g-b']);
  orchAssert.equal(orchEffective({ epicKey: 'EP-1', goalIds: [], rejectedGoalIds: ['g-a', 'g-b'] }, epics).via, null);
});
