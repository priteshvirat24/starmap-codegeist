// Starmap engine evaluation. Usage: npm run eval  (or: node eval/run.mjs --set dev|fresh|all)
//
// Each case is dropped, on its own, into the demo site (plus 3 extra goals) as an
// unlinked issue, and the engine is run exactly as the app runs it: analyze(data, { now }).
// The suggestion for that one issue is compared with the label. A keyword-overlap
// baseline is scored on the same cases.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyze, AUTO_THRESHOLD, ASK_THRESHOLD } from '../src/engine/align.js';
import { tokenize } from '../src/engine/text.js';
import { universeForCase, baseUniverse, EVAL_NOW } from './universe.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const which = arg('set', 'all');
const sets = which === 'all' ? ['dev', 'fresh'] : [which];

// ---- systems ---------------------------------------------------------------

function runEngine(c) {
  const data = universeForCase(c);
  const a = analyze(data, { now: EVAL_NOW });
  const item = a.items.find((it) => it.key === 'EVAL-1');
  const s = item.suggestion || { action: 'none' };
  return {
    action: s.action,
    goalId: s.goalId ?? null,
    confidence: s.confidence ?? null,
    reasons: s.reasons || [],
    alternatives: (s.alternatives || []).map((x) => ({ goalId: x.goalId, confidence: x.confidence })),
  };
}

// Baseline: most shared non-stopword tokens (same tokenizer/stemmer as the engine)
// between the item (summary + description) and each goal (name + description).
// Links if at least 1 token is shared. Ties go to the goal listed first.
const BASE_GOALS = baseUniverse().goals.map((g) => ({ id: g.id, tokens: new Set(tokenize(`${g.name} ${g.description}`)) }));
function runBaseline(c) {
  const itemTokens = new Set(tokenize(`${c.summary} ${c.description || ''}`));
  const scored = BASE_GOALS.map((g) => ({ goalId: g.id, shared: [...itemTokens].filter((t) => g.tokens.has(t)) }));
  let best = scored[0];
  for (const s of scored) if (s.shared.length > best.shared.length) best = s;
  const tied = scored.filter((s) => s.shared.length === best.shared.length && s.goalId !== best.goalId).map((s) => s.goalId);
  if (best.shared.length < 1) return { action: 'none', goalId: null, shared: [], tiedWith: [] };
  return { action: 'auto', goalId: best.goalId, shared: best.shared, tiedWith: tied };
}

// ---- scoring ---------------------------------------------------------------

function outcome(expected, r) {
  if (expected === null) {
    if (r.action === 'auto') return 'false-link-on-null';
    if (r.action === 'ask') return 'asked-on-null';
    return 'correct-none';
  }
  if (r.action === 'auto') return r.goalId === expected ? 'auto-correct' : 'auto-wrong';
  if (r.action === 'ask') return r.goalId === expected ? 'ask-right-goal' : 'ask-wrong-goal';
  return 'missed';
}

function metrics(rows, sys) {
  const n = (o) => rows.filter((r) => r[sys].outcome === o).length;
  const pos = rows.filter((r) => r.expected !== null).length;
  const nul = rows.length - pos;
  const m = {
    cases: rows.length,
    casesWithGoal: pos,
    casesNull: nul,
    autoCorrect: n('auto-correct'),
    autoWrongGoal: n('auto-wrong'),
    askRightGoal: n('ask-right-goal'),
    askWrongGoal: n('ask-wrong-goal'),
    missed: n('missed'),
    correctNoneOnNull: n('correct-none'),
    askedOnNull: n('asked-on-null'),
    falseLinksOnNull: n('false-link-on-null'),
  };
  m.autoLinksTotal = m.autoCorrect + m.autoWrongGoal + m.falseLinksOnNull;
  m.falseLinksTotal = m.autoWrongGoal + m.falseLinksOnNull;
  m.askedTotal = m.askRightGoal + m.askWrongGoal + m.askedOnNull;
  m.autoPrecision = m.autoLinksTotal ? +(m.autoCorrect / m.autoLinksTotal).toFixed(3) : null;
  const routed = m.autoLinksTotal + m.askedTotal;
  m.autoPlusAskDecisions = routed;
  m.autoPlusAskRightGoal = m.autoCorrect + m.askRightGoal;
  m.autoPlusAskRightShare = routed ? +(m.autoPlusAskRightGoal / routed).toFixed(3) : null;
  return m;
}

// ---- run -------------------------------------------------------------------

const resultsDir = join(here, 'results');
mkdirSync(resultsDir, { recursive: true });
const summary = { ranAt: new Date().toISOString(), engineThresholds: { AUTO_THRESHOLD, ASK_THRESHOLD }, now: EVAL_NOW, sets: {} };

for (const set of sets) {
  const file = join(here, `cases.${set}.json`);
  const raw = readFileSync(file, 'utf8');
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const { cases } = JSON.parse(raw);
  const rows = cases.map((c) => {
    const engine = runEngine(c);
    const baseline = runBaseline(c);
    engine.outcome = outcome(c.expected, engine);
    baseline.outcome = outcome(c.expected, baseline);
    return { id: c.id, tags: c.tags, summary: c.summary, expected: c.expected, engine, baseline };
  });
  const m = { engine: metrics(rows, 'engine'), baseline: metrics(rows, 'baseline') };
  writeFileSync(join(resultsDir, `${set}.json`), JSON.stringify({ set, casesFile: `eval/cases.${set}.json`, sha256, ranAt: summary.ranAt, metrics: m, rows }, null, 2) + '\n');
  summary.sets[set] = { sha256, ...m };

  console.log(`\n== ${set} (${rows.length} cases: ${m.engine.casesWithGoal} with a goal, ${m.engine.casesNull} null) ==`);
  const keys = ['autoCorrect', 'autoWrongGoal', 'askRightGoal', 'askWrongGoal', 'missed', 'correctNoneOnNull', 'askedOnNull', 'falseLinksOnNull', 'falseLinksTotal', 'autoPrecision', 'autoPlusAskRightShare'];
  console.log('metric'.padEnd(24), 'engine'.padStart(8), 'baseline'.padStart(9));
  for (const k of keys) console.log(k.padEnd(24), String(m.engine[k]).padStart(8), String(m.baseline[k]).padStart(9));
  for (const r of rows) {
    const e = r.engine;
    console.log(`  ${r.id} exp=${r.expected ?? 'null'} engine=${e.action}:${e.goalId ?? '-'}@${e.confidence ?? '-'} [${e.outcome}] base=${r.baseline.goalId ?? '-'} [${r.baseline.outcome}]`);
  }
}

writeFileSync(join(resultsDir, `summary${which === 'all' ? '' : `.${which}`}.json`), JSON.stringify(summary, null, 2) + '\n');
console.log(`\nWrote ${sets.map((s) => `eval/results/${s}.json`).join(', ')}`);
