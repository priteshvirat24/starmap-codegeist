// Realistic mock of the Starmap resolver API (see CONTRACT.md), used whenever the
// Forge bridge is unavailable (npm run dev / vite preview). It keeps state in
// memory so heal / undo / answer / rescue / create all behave like the backend.
// URL flags: ?real mimics a live site (17 Atlassian goals from Teamwork Graph, ~90 unlinked items),
// ?twgdown makes Teamwork Graph unavailable, ?empty starts from the empty state, ?fail makes getStarmap error, ?seedfail makes the first seed fail, ?nolive skips the live star, ?noitems keeps the goals but no work,
// ?demo starts as if the demo data was already loaded into MOB ("Sample data" label), ?oneproj lists a single software project.
// ?lumen runs the real engine (src/engine) over the Lumen demo universe (src/data/demoUniverse.js), the same data the
// seeder loads into a live site, so the local preview shows the same numbers as a seeded site.

import { recompute, isActiveStatus } from './model.js';
import { analyze } from '../../../src/engine/align.js';
import { rescueDarkGoal } from '../../../src/engine/suggest.js';
import { DEMO, DEMO_HISTORY, DEMO_NOW } from '../../../src/data/demoUniverse.js';

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const DAY = 86400000;
const NOW = Date.now();
const daysAgo = (d) => new Date(NOW - d * DAY).toISOString();

const GOALS = [
  { id: 'g-mobile', name: 'Grow mobile conversion', description: 'Lift app checkout conversion from 2.1% to 3% by the end of Q2 by removing friction from browse-to-pay.', status: 'On track', owner: 'Maya Chen', targetDate: '2027-06-30', source: 'starmap' },
  { id: 'g-support', name: 'Reduce support load', description: 'Cut tickets per 1,000 customers by 30% with self-serve fixes, clearer errors and smarter triage.', status: 'On track', owner: 'Arjun Patel', targetDate: '2027-03-31', source: 'starmap' },
  { id: 'g-eu', name: 'Expand to EU market', description: 'Launch in Germany and France with GDPR-ready data residency, local payments and VAT.', status: 'At risk', owner: 'Lena Fischer', targetDate: '2027-04-15', source: 'starmap' },
  { id: 'g-billing', name: 'Self-serve billing', description: 'Let customers manage invoices, cards and refunds themselves instead of contacting support.', status: 'No update', owner: 'Tom Okafor', targetDate: '2027-05-31', source: 'starmap' },
  { id: 'g-cost', name: 'Cut cloud costs 20%', description: 'Reduce monthly cloud spend by a fifth without hurting latency or reliability.', status: 'On track', owner: 'Priya Nair', targetDate: '2027-02-28', source: 'starmap' },
];

const PEOPLE = ['Maya Chen', 'Arjun Patel', 'Lena Fischer', 'Tom Okafor', 'Priya Nair', 'Sam Rivera', 'Noor Haddad', 'Kenji Mori', 'Ava Brooks', 'Diego Santos'];

const EPICS = [
  ['One-tap checkout', 'g-mobile', 3],
  ['App onboarding redesign', 'g-mobile', 5],
  ['Push notification campaigns', 'g-mobile', 9],
  ['In-app help center', 'g-support', 2],
  ['Smarter error messages', 'g-support', 4],
  ['Chatbot triage', 'g-support', 6],
  ['Data residency in Frankfurt', 'g-eu', 31],
  ['German and French localisation', 'g-eu', 22],
  ['Rightsize compute fleet', 'g-cost', 3],
  ['Storage lifecycle policies', 'g-cost', 8],
];

const CHILDREN = {
  'g-mobile': ['Fix Apple Pay sheet freezing on iOS 18', 'Cache cart between app sessions', 'A/B test single-page checkout', 'Reduce app cold start under 2s', 'Saved addresses in checkout', 'Deep link from promo push to product', 'Onboarding carousel copy update', 'Track checkout funnel drop-offs', 'Android back button exits checkout', 'Guest checkout without account', 'Prefetch product images on Wi-Fi', 'Quiet hours for marketing pushes'],
  'g-support': ['Explain card decline reasons in UI', 'Help center search returns stale articles', 'Auto-reply for password reset tickets', 'Chatbot hand-off to a human agent', 'Add "Was this helpful?" to articles', 'Rewrite timeout error copy', 'Self-serve order cancellation', 'Tag tickets by product area automatically', 'Surface order status in chat widget', 'Deflect duplicate tickets'],
  'g-eu': ['VAT calculation for DE and FR', 'Translate checkout strings to German', 'Cookie consent banner (TTDSG)', 'EU region database replica', 'SEPA direct debit support', 'GDPR data export endpoint', 'French legal pages review', 'Route EU traffic to Frankfurt'],
  'g-cost': ['Move batch jobs to spot instances', 'Delete orphaned EBS volumes', 'Tune autoscaling thresholds', 'S3 Intelligent-Tiering for logs', 'Downsize staging at night', 'Reserved instances for core DB', 'Drop unused CloudWatch metrics'],
};

const STRAYS_AUTO = [
  ['Fix checkout crash on Android 15', 'g-mobile', 0.91, '"checkout", "android", "crash"'],
  ['Speed up product page load in app', 'g-mobile', 0.86, '"app", "product", "load"'],
  ['Apple Pay button missing on iPad', 'g-mobile', 0.88, '"apple", "pay", "checkout"'],
  ['Persist promo code through checkout', 'g-mobile', 0.84, '"promo", "checkout"'],
  ['Mobile cart badge shows wrong count', 'g-mobile', 0.79, '"mobile", "cart"'],
  ['Biometric login for returning buyers', 'g-mobile', 0.81, '"login", "buyers", "app"'],
  ['Smaller hero images on mobile web', 'g-mobile', 0.77, '"mobile", "images"'],
  ['Help article for refund timelines', 'g-support', 0.89, '"help", "article", "tickets"'],
  ['Clearer "payment failed" message', 'g-support', 0.92, '"error", "message", "payment"'],
  ['Chatbot answers delivery ETA', 'g-support', 0.87, '"chatbot", "delivery", "tickets"'],
  ['Self-serve address change after order', 'g-support', 0.83, '"self-serve", "order"'],
  ['Macro for "where is my order" tickets', 'g-support', 0.85, '"tickets", "order"'],
  ['Status page link in error toasts', 'g-support', 0.78, '"error", "status"'],
  ['Reduce password reset emails bouncing', 'g-support', 0.8, '"password", "reset", "tickets"'],
  ['Archive cold analytics tables', 'g-cost', 0.84, '"storage", "cost", "tables"'],
  ['Turn off idle preview environments', 'g-cost', 0.9, '"idle", "compute", "cost"'],
  ['Compress API responses with Brotli', 'g-cost', 0.76, '"egress", "cost"'],
  ['Right-size Redis cluster', 'g-cost', 0.82, '"right-size", "cluster"'],
  ['German date formats in receipts', 'g-eu', 0.83, '"german", "receipts"'],
  ['iDEAL and Bancontact payment methods', 'g-eu', 0.79, '"eu", "payment", "local"'],
  ['EU customer data stays in eu-central-1', 'g-eu', 0.88, '"eu", "data", "residency"'],
];

const STRAYS_ASK = [
  ['Add Apple Pay to web checkout', 'g-mobile', 0.62, 'g-support', 0.41],
  ['Rework FAQ page layout', 'g-support', 0.58, 'g-mobile', 0.44],
  ['Currency switcher in header', 'g-eu', 0.55, 'g-mobile', 0.47],
  ['Shrink log retention to 14 days', 'g-cost', 0.6, 'g-eu', 0.42],
  ['Email receipts with invoice PDF', 'g-billing', 0.57, 'g-support', 0.46],
  ['Faster search on order history', 'g-support', 0.52, 'g-mobile', 0.48],
];

const STRAYS_NONE = ['Upgrade ESLint to v9', 'Plan Q1 team offsite', 'Rename #eng-random Slack channel'];

const REQUEST_TEXT = [
  ['Cannot download past invoices as PDF', 'invoice'], ['Need invoice copies for our auditors', 'invoice'], ['Invoice shows wrong company VAT number', 'invoice'],
  ['Please resend March invoice', 'invoice'], ['Invoice download link expired', 'invoice'], ['Bulk export invoices for finance', 'invoice'],
  ['Where can I download invoices?', 'invoice'], ['Invoice PDF missing PO number', 'invoice'], ['Monthly invoice never arrived', 'invoice'],
  ['Update card without calling support', 'card'], ['Card expired, cannot change it in app', 'card'], ['Add a second payment card', 'card'],
  ['Remove old card from account', 'card'], ['Change card before renewal', 'card'], ['Billing card update fails', 'card'], ['Switch from card to invoice billing', 'card'],
  ['Where is my refund?', 'refund'], ['Refund status not visible', 'refund'], ['Refund promised 10 days ago', 'refund'], ['Track partial refund', 'refund'], ['Refund went to old card', 'refund'],
  ['Change billing email address', 'other'], ['Cancel plan from settings', 'other'], ['Downgrade seats mid-cycle', 'other'],
];
const ORGS = ['Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark'];

function build() {
  seed = 7;
  let n = 100;
  const key = () => `IS-${n++}`;
  const epics = [];
  const issues = [];
  for (const [summary, goalId, staleDays] of EPICS) {
    const ek = key();
    epics.push({ key: ek, summary, description: summary, goalIds: [goalId], status: 'In Progress', updated: daysAgo(staleDays) });
    const pool = CHILDREN[goalId];
    const count = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const done = rand() < 0.28;
      issues.push({ key: key(), summary: pick(pool), description: '', epicKey: ek, goalIds: [], status: done ? 'Done' : pick(['To Do', 'In Progress', 'In Review']), assignee: pick(PEOPLE), updated: daysAgo(goalId === 'g-eu' ? 18 + Math.floor(rand() * 12) : Math.floor(rand() * 9)) });
    }
  }
  // A finished epic for the dark goal: "similar past epic" evidence.
  epics.push({ key: key(), summary: 'Legacy invoice export', description: 'Let admins export invoices as CSV.', goalIds: ['g-billing'], status: 'Done', updated: daysAgo(52), outcome: 'Cut invoice tickets 40% in Q1' });
  issues.push({ key: key(), summary: 'Quarterly cost review dashboard', description: '', epicKey: null, goalIds: ['g-cost'], status: 'In Progress', assignee: 'Priya Nair', updated: daysAgo(2) });
  issues.push({ key: key(), summary: 'Measure checkout conversion weekly', description: '', epicKey: null, goalIds: ['g-mobile'], status: 'To Do', assignee: 'Maya Chen', updated: daysAgo(1) });

  const strayEpic = { key: key(), summary: 'Observability cleanup', description: '', goalIds: [], status: 'To Do', updated: daysAgo(4) };
  epics.push(strayEpic);

  const suggestions = new Map();
  const gName = (id) => GOALS.find((g) => g.id === id).name;
  suggestions.set(strayEpic.key, { goalId: 'g-cost', goalName: gName('g-cost'), confidence: 0.81, reasons: ['Shares "metrics", "logs", "cost" with this goal', '3 of 4 recently closed ops epics serve this goal'], action: 'auto', alternatives: [] });

  const strayIssue = (summary, k = key(), assignee = pick(PEOPLE)) => {
    issues.push({ key: k, summary, description: '', epicKey: null, goalIds: [], status: pick(['To Do', 'In Progress']), assignee, updated: daysAgo(Math.floor(rand() * 10)) });
    return k;
  };
  for (const [summary, goalId, conf, shared] of STRAYS_AUTO) {
    const k = strayIssue(summary);
    const reasons = [`Shares ${shared} with this goal`];
    if (rand() > 0.4) reasons.push(`${2 + Math.floor(rand() * 3)} of 5 recent issues by the same assignee serve this goal`);
    suggestions.set(k, { goalId, goalName: gName(goalId), confidence: conf, reasons, action: 'auto', alternatives: [] });
  }
  STRAYS_ASK.forEach(([summary, goalId, conf, altId, altConf], i) => {
    const k = i === 0 ? strayIssue(summary, 'IS-9', 'Sam Rivera') : strayIssue(summary);
    suggestions.set(k, {
      goalId, goalName: gName(goalId), confidence: conf, action: 'ask',
      reasons: [`Shares words with "${gName(goalId)}"`, `Close call with "${gName(altId)}", so asking instead of linking`],
      alternatives: [{ goalId: altId, goalName: gName(altId), confidence: altConf, reasons: [] }],
    });
  });
  for (const summary of STRAYS_NONE) {
    const k = strayIssue(summary);
    suggestions.set(k, { goalId: 'g-cost', goalName: gName('g-cost'), confidence: 0.18, reasons: ['No goal shares enough words with this item'], action: 'none' });
  }

  const requests = REQUEST_TEXT.map(([summary, topic], i) => ({
    key: `RQ-${61 + i}`, summary, description: summary, org: ORGS[(i * 7 + topic.length) % ORGS.length], topic,
    status: rand() < 0.3 ? 'Resolved' : 'Waiting for support', created: daysAgo(Math.floor(rand() * 60)), resolvedBy: rand() < 0.5 ? 'Arjun Patel' : 'Noor Haddad',
  }));

  return { data: { goals: structuredClone(GOALS), epics, issues, requests }, suggestions };
}

// ---------- ?real: a live site with Atlassian Goals and no links yet ----------
const ATL_GOALS = [
  '[KR] Best in Class Mobile App experience',
  'Increase Global Revenue by 15% in FY27',
  'Reduce customer churn below 4% across all enterprise segments',
  '[OKR] Launch Lumen Commerce in APAC',
  'Achieve SOC 2 Type II certification',
  'Improve platform reliability to 99.95% uptime',
  '[KR] Cut average support resolution time in half',
  'Grow self-serve signups 3x',
  'Modernise the checkout and payments stack',
  'Build a data platform the whole company can trust',
  'Make every release accessible (WCAG 2.2 AA)',
  'Reduce infrastructure spend per customer by 25%',
  '[KR] NPS of 50+ for the merchant dashboard',
  'Hire and onboard 40 engineers without slowing delivery',
  'Partner integrations: Shopify, Salesforce and SAP',
  'Sustainability: carbon-neutral cloud by 2028',
  'Developer experience: CI under 10 minutes',
];
const REAL_PROJECTS = [
  { key: 'LUM', name: 'Lumen Commerce', type: 'software' },
  { key: 'OPS', name: 'Platform Ops', type: 'software' },
  { key: 'WEB', name: 'Web Storefront', type: 'software' },
  { key: 'HELP', name: 'Customer Help Desk', type: 'service_desk' },
];
const REAL_SUMMARIES = [
  'Update onboarding emails', 'Fix flaky payment webhook test', 'Migrate cron jobs to scheduler', 'Dark mode for merchant dashboard', 'Investigate slow order search',
  'Rotate API signing keys', 'Add retry to Shopify sync', 'Audit log export for SOC 2', 'Refactor cart service', 'Crash on Android when switching stores',
  'Tidy up feature flags', 'Improve error page copy', 'Add SAP connector spike', 'Load test checkout for Black Friday', 'Alert on queue backlog',
  'Remove legacy v1 endpoints', 'Accessibility pass on settings page', 'Translate storefront to Japanese', 'Move images to new CDN', 'Weekly churn report',
  'Pager rotation for platform team', 'Bump Node to 22', 'Hiring loop for SRE', 'Reduce Docker image size', 'Support macros for refunds',
];
const ari = (i) => `ari:cloud:townsquare:4b1f0c4e-8d2a-4f7e-9c1a-${String(100000000000 + i * 7919).slice(-12)}:goal/${1000 + i}`;

function buildReal() {
  seed = 11;
  const goals = ATL_GOALS.map((name, i) => ({
    id: ari(i), name, description: '', status: pick(['On track', 'No update', 'At risk', 'Pending']), owner: pick(PEOPLE), targetDate: '2027-06-30', source: 'atlassian',
  }));
  const issues = [];
  const suggestions = new Map();
  const counters = {};
  for (let i = 0; i < 92; i++) {
    const proj = REAL_PROJECTS[i % 3].key;
    counters[proj] = (counters[proj] || 40) + 1 + Math.floor(rand() * 3);
    const key = `${proj}-${counters[proj]}`;
    const summary = `${pick(REAL_SUMMARIES)}${rand() < 0.3 ? ` (${proj})` : ''}`;
    issues.push({ key, summary, description: '', epicKey: null, goalIds: [], status: rand() < 0.08 ? 'Done' : pick(['To Do', 'In Progress', 'In Review']), assignee: pick(PEOPLE), updated: daysAgo(Math.floor(rand() * 20)) });
    const g = pick(goals);
    let action = 'none';
    let conf = 0.2 + rand() * 0.2;
    if (i % 5 !== 4 && i < 80 && issues.length % 12 !== 0) {
      if (i % 9 === 0) { action = 'auto'; conf = 0.78 + rand() * 0.15; }
      else if (i % 2 === 0 || i % 3 === 0 || i % 7 === 1) { action = 'ask'; conf = 0.45 + rand() * 0.25; }
    }
    suggestions.set(key, { goalId: g.id, goalName: g.name, confidence: Math.round(conf * 100) / 100, action, reasons: [`Shares words with "${g.name}"`], alternatives: [] });
  }
  return { data: { goals: [], epics: [], issues, requests: [] }, suggestions, atlassian: goals };
}

function analyzeMock(data, suggestions) {
  const epicByKey = new Map(data.epics.map((e) => [e.key, e]));
  const items = [
    ...data.epics.map((e) => ({ ...e, type: 'epic' })),
    ...data.issues.map((i) => ({ ...i, type: 'issue' })),
  ].map((it) => {
    let goalIds = it.goalIds || [];
    let via = goalIds.length ? 'direct' : null;
    let epicKey;
    if (!goalIds.length && it.epicKey && epicByKey.get(it.epicKey)?.goalIds?.length) {
      goalIds = epicByKey.get(it.epicKey).goalIds;
      via = 'epic';
      epicKey = it.epicKey;
    }
    const entry = { key: it.key, type: it.type, summary: it.summary, active: isActiveStatus(it.status), goalIds, via, suggestion: null };
    if (epicKey) entry.epicKey = epicKey;
    if (!goalIds.length) entry.suggestion = suggestions.get(it.key) || null;
    return entry;
  });
  const goals = data.goals.map((g) => {
    const linked = items.filter((it) => it.goalIds.includes(g.id));
    const active = linked.filter((it) => it.active);
    let state = 'lit';
    if (!active.length) state = 'dark';
    else if (/risk/i.test(g.status || '')) state = 'atRisk';
    return { ...g, workCount: linked.length, activeCount: active.length, lastTouched: daysAgo(g.id === 'g-eu' ? 18 : 1), state };
  });
  return recompute({ goals, items });
}

function buildHistory() {
  const out = [];
  let score = 79;
  for (let d = 89; d >= 0; d--) {
    const i = 89 - d;
    if (i >= 35 && i <= 41) score -= 3.2;
    else if (i > 41) score += 0.06 + (rand() - 0.5) * 1.1;
    else score += (rand() - 0.5) * 1.4;
    out.push({
      date: new Date(NOW - d * DAY).toISOString().slice(0, 10),
      score: Math.max(0, Math.min(100, Math.round(score))),
      goals: {
        'g-mobile': 'lit',
        'g-support': i > 36 && i < 48 ? 'atRisk' : 'lit',
        'g-eu': i > 50 ? 'atRisk' : 'lit',
        'g-billing': i > 38 ? 'dark' : i > 30 ? 'atRisk' : 'lit',
        'g-cost': i < 12 ? 'atRisk' : 'lit',
      },
    });
  }
  return out;
}

const flags = typeof location !== 'undefined' ? location.search : '';
const empty = /[?&]empty\b/.test(flags);
const real = /[?&]real\b/.test(flags);
const twgDown = /[?&]twgdown\b/.test(flags);
const lumen = /[?&]lumen\b/.test(flags) && !real;
let state = real ? buildReal() : lumen ? { data: structuredClone(DEMO), suggestions: new Map() } : build();
if (empty) state.data = { goals: [], epics: [], issues: [], requests: [] };
// ?noitems: goals exist but no work is in scope yet (a fresh scope on a real site).
if (/[?&]noitems\b/.test(flags)) state.data = { ...state.data, epics: [], issues: [] };
let history = empty || real ? [] : lumen ? structuredClone(DEMO_HISTORY) : buildHistory();
// Atlassian goals (Teamwork Graph) live outside our data, like the real backend.
const atlassianGoals = real ? state.atlassian : [];
let config = { projectKeys: null, atlassianGoals: 'all' };

// Apply the scope like service.loadData: project filter + Atlassian goal mode.
function scoped() {
  const keys = config.projectKeys;
  // Demo items (IS-*) stand in for whatever project the demo was seeded into.
  const inScope = (k) => !keys || keys.includes(k.split('-')[0]) || k.startsWith('IS-') || (lumen && k.startsWith('EP-'));
  const epics = state.data.epics.filter((e) => inScope(e.key));
  const issues = state.data.issues.filter((i) => inScope(i.key));
  const linked = new Set([...epics, ...issues].flatMap((x) => x.goalIds || []));
  let twg;
  let extra = [];
  if (config.atlassianGoals === 'none') twg = { available: false, reason: 'Atlassian goals are hidden in the current scope.', notes: [], count: 0, mode: 'none' };
  else if (twgDown) twg = { available: false, reason: 'Teamwork Graph is not enabled for this site yet, so only Starmap goals are shown.', notes: [], count: 0, mode: config.atlassianGoals, total: 0 };
  else {
    extra = atlassianGoals.filter((g) => config.atlassianGoals !== 'linked' || linked.has(g.id));
    twg = { available: true, reason: null, notes: real ? ['Goal status read for the first 25 goals only.'] : [], count: extra.length, mode: config.atlassianGoals, total: atlassianGoals.length };
  }
  const data = { ...state.data, goals: [...state.data.goals, ...extra], epics, issues };
  return { data, twg };
}
// Evidence-log entries shaped like the backend's (see service.js traceEntry).
const tr = (event, api, id = null, state = 'ok') => ({ event, api, id, state, at: new Date().toISOString() });
const PROP = (k) => `Jira REST · PUT /rest/api/3/issue/${k}/properties/starmap`;
const RT = 'Forge Realtime · publishGlobal starmap-events';
let twgReads = 0;
const batches = new Map();
let lastBatch = null;
let seedStatus = { state: 'idle', step: '', done: 0, total: 0 };
if (/[?&]demo\b/.test(flags) && !empty && !real) {
  const pk = lumen ? 'SHOP' : 'MOB';
  seedStatus = { state: 'done', step: 'Done', done: 64, total: 64, projectKey: pk };
  config = { projectKeys: [pk], atlassianGoals: 'linked' };
}
const listeners = new Set();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bump = 0;
const allItems = () => [...state.data.epics, ...state.data.issues];

// Lumen mode: the real engine, decorated like service.computeUiAnalysis, with rejected goals respected.
function analyzeLumen(data) {
  const a = analyze(data, { now: DEMO_NOW });
  const byKey = new Map([...data.epics, ...data.issues].map((x) => [x.key, x]));
  const items = a.items.map((it) => {
    const src = byKey.get(it.key);
    const no = src?.rejectedGoalIds || [];
    if (it.suggestion?.goalId && no.includes(it.suggestion.goalId)) it = { ...it, suggestion: { ...it.suggestion, action: 'none' } };
    return { ...it, linkedBy: src?.linkedBy || null, linkConfidence: src?.linkConfidence ?? null, linkReasons: src?.linkReasons || [], confidence: src?.linkConfidence ?? null, reasons: src?.linkReasons || [] };
  });
  const { goalById, ...rest } = a;
  return recompute({ ...rest, items });
}

function snapshot() {
  const analysis = lumen ? analyzeLumen(scoped().data) : analyzeMock(scoped().data, state.suggestions);
  if (history.length) history[history.length - 1] = { ...history[history.length - 1], score: analysis.score, goals: Object.fromEntries(analysis.goals.map((g) => [g.id, g.state])) };
  return analysis;
}

function emit(payload) {
  for (const cb of listeners) cb(payload);
}

const handlers = {
  async getStarmap() {
    await wait(500);
    const analysis = snapshot();
    // Like the real resolver: no item descriptions in `data`, and seed status rides along.
    const strip = (arr) => arr.map(({ description, ...rest }) => rest);
    const sc = scoped();
    const data = { goals: sc.data.goals, epics: strip(sc.data.epics), issues: strip(sc.data.issues), requests: strip(state.data.requests), twg: sc.twg };
    const twg = { ...sc.twg, source: sc.twg.mode === 'none' ? 'hidden' : !sc.twg.available ? 'unavailable' : twgReads++ ? 'cached' : 'live' };
    data.twg = twg;
    const items = sc.data.epics.length + sc.data.issues.length;
    const trace = [
      tr(`Loaded ${items} work items and ${state.data.requests.length} customer requests`, 'Jira REST · POST /rest/api/3/search/jql', config.projectKeys?.join(', ') || 'all projects'),
      tr(
        { live: `Read ${twg.count} Atlassian goals live from Teamwork Graph`, cached: `Used ${twg.count} Atlassian goals from the last Teamwork Graph read (cached)`, hidden: 'Skipped Atlassian goals (hidden in the current scope)', unavailable: `Teamwork Graph unavailable: ${twg.reason}` }[twg.source],
        'Teamwork Graph · atlassianUserGoalsAndProjects',
        `${twg.count} goals · ${twg.source}`,
        twg.source === 'unavailable' ? 'failed' : twg.source === 'hidden' ? 'skipped' : 'ok',
      ),
    ];
    return { analysis, data, goals: sc.data.goals, history, config: { ...config }, seed: seedStatus, siteUrl: '', trace };
  },
  async getConfig() {
    await wait(120);
    return { ...config };
  },
  async saveConfig({ projectKeys = null, atlassianGoals = 'all' } = {}) {
    await wait(250);
    config = { projectKeys: Array.isArray(projectKeys) && projectKeys.length ? projectKeys : null, atlassianGoals: ['all', 'linked', 'none'].includes(atlassianGoals) ? atlassianGoals : 'all' };
    return { ok: true, config: { ...config } };
  },
  async heal({ keys } = {}) {
    await wait(450);
    const before = snapshot();
    const targets = before.autoFixes.filter((s) => !keys || keys.includes(s.key));
    const batchId = `b${++bump}`;
    const items = [];
    for (const s of targets) {
      const it = allItems().find((x) => x.key === s.key);
      items.push({ key: s.key, prevGoalIds: [...(it.goalIds || [])], newGoalIds: [s.suggestion.goalId] });
      Object.assign(it, { goalIds: [s.suggestion.goalId], linkedBy: 'auto', linkConfidence: s.suggestion.confidence, linkReasons: s.suggestion.reasons });
    }
    batches.set(batchId, items);
    lastBatch = batchId;
    const after = snapshot();
    if (!targets.length) return { batchId: null, applied: [], failed: [], scoreBefore: before.score, scoreAfter: before.score, trace: [tr('Heal found nothing confident enough to link', 'Starmap engine', null, 'skipped')] };
    const trace = targets.map((t) => tr(`Linked ${t.key} to ${t.suggestion.goalName}`, PROP(t.key), t.key));
    trace.push(tr(`Saved Undo batch for ${targets.length} links`, `Forge KVS · heal:${batchId}`, batchId), tr(`Told every open map about the heal (alignment ${before.score}% to ${after.score}%)`, RT, batchId));
    return {
      trace,
      batchId,
      applied: targets.map((s) => ({ key: s.key, goalId: s.suggestion.goalId, goalName: s.suggestion.goalName, confidence: s.suggestion.confidence, reasons: s.suggestion.reasons })),
      scoreBefore: before.score,
      scoreAfter: after.score,
    };
  },
  async undoHeal({ batchId } = {}) {
    await wait(350);
    const id = batchId || lastBatch;
    const items = batches.get(id) || [];
    for (const r of items) {
      const it = allItems().find((x) => x.key === r.key);
      it.goalIds = r.prevGoalIds;
      delete it.linkedBy;
    }
    batches.delete(id);
    return { restored: items.length, trace: [...items.map((r) => tr(`Undid the link on ${r.key}`, PROP(r.key), r.key)), tr(`Told every open map about the undo (${items.length} restored)`, RT, id)] };
  },
  async answerQuestion({ key, goalId, accept }) {
    await wait(250);
    const it = allItems().find((x) => x.key === key);
    if (accept && it) Object.assign(it, { goalIds: [goalId], linkedBy: 'human' });
    if (!accept) state.suggestions.set(key, { ...state.suggestions.get(key), action: 'none' });
    if (!accept && it && lumen) it.rejectedGoalIds = [...(it.rejectedGoalIds || []), goalId];
    const g = state.data.goals.find((x) => x.id === goalId);
    return { ok: true, trace: [tr(accept ? `Linked ${key} to ${g?.name} (confirmed by a person)` : `Recorded "no" for ${key}`, PROP(key), key), tr('Told every open map about the answer', RT, key)] };
  },
  async linkItem({ key, goalId }) {
    const it = allItems().find((x) => x.key === key);
    if (it) it.goalIds = [...new Set([...(it.goalIds || []), goalId])];
    const g = state.data.goals.find((x) => x.id === goalId);
    return { ok: true, trace: [tr(`Linked ${key} to ${g?.name}`, PROP(key), key), tr('Told every open map about the link', RT, key)] };
  },
  async unlinkItem({ key, goalId }) {
    await wait(200);
    const it = allItems().find((x) => x.key === key);
    if (it) {
      it.goalIds = (it.goalIds || []).filter((g) => g !== goalId);
      delete it.linkedBy;
    }
    return { ok: true, trace: [tr(`Unlinked ${key} from its goal`, PROP(key), key), tr('Told every open map about the unlink', RT, key)] };
  },
  async rescueGoal({ goalId }) {
    await wait(800);
    const goal = state.data.goals.find((g) => g.id === goalId);
    if (lumen) return rescueDarkGoal(goal, state.data);
    const byTopic = (t) => state.data.requests.filter((r) => r.topic === t);
    const orgs = (reqs) => {
      const m = new Map();
      for (const r of reqs) m.set(r.org, (m.get(r.org) || 0) + 1);
      return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([org, count]) => ({ org, count }));
    };
    const past = state.data.epics.find((e) => e.outcome);
    const mk = (title, topic, owner, reasons, similar) => {
      const reqs = byTopic(topic);
      return { title, evidenceCount: reqs.length, evidenceKeys: reqs.map((r) => r.key), topOrgs: orgs(reqs), similarPastEpic: similar, suggestedOwner: owner, reasons };
    };
    return {
      goalId,
      goalName: goal?.name || '',
      suggestions: [
        mk('Invoice download', 'invoice', 'Arjun Patel', ['9 customer requests in 60 days ask for invoices', 'Arjun resolved 5 of them by hand'], past ? { key: past.key, summary: past.summary, outcome: past.outcome } : null),
        mk('Card update', 'card', 'Noor Haddad', ['7 requests ask to change a payment card', 'Noor resolved 4 of them'], null),
        mk('Refund status', 'refund', 'Sam Rivera', ['5 requests chase a refund that was already issued'], null),
      ],
    };
  },
  async createSuggestedEpic({ goalId, suggestion, projectKey }) {
    await wait(700);
    const k = `${projectKey || 'IS'}-${200 + ++bump}`;
    state.data.epics.push({ key: k, summary: suggestion.title, description: '', goalIds: [goalId], status: 'To Do', updated: new Date().toISOString() });
    const g = state.data.goals.find((x) => x.id === goalId);
    return {
      key: k,
      trace: [
        tr(`Created epic ${k} "${suggestion.title}" in ${projectKey || 'IS'}`, 'Jira REST · POST /rest/api/3/issue', k),
        tr(`Linked ${k} to ${g?.name}`, PROP(k), k),
        tr('Told every open map about the new epic', RT, k),
      ],
    };
  },
  async whatIf({ dropGoalId }) {
    await wait(400);
    const a = snapshot();
    const orphaned = a.items.filter((it) => it.goalIds.length === 1 && it.goalIds[0] === dropGoalId && it.active);
    const people = new Set();
    for (const o of orphaned) {
      const src = state.data.issues.find((x) => x.key === o.key);
      if (src?.assignee) people.add(src.assignee);
    }
    const after = recompute({ ...a, items: a.items.map((it) => ({ ...it, goalIds: it.goalIds.filter((g) => g !== dropGoalId) })) });
    return {
      orphanedItems: orphaned.map((o) => o.key),
      orphanedPeople: [...people],
      unansweredRequests: dropGoalId === 'g-support' ? state.data.requests.filter((r) => r.status !== 'Resolved').slice(0, 6).map((r) => r.key) : [],
      scoreAfter: after.score,
    };
  },
  async saveGoal(goal) {
    await wait(300);
    const i = state.data.goals.findIndex((g) => g.id === goal.id);
    if (i >= 0) state.data.goals[i] = goal;
    else state.data.goals.push(goal);
    return { ok: true };
  },
  async deleteGoal({ id }) {
    state.data.goals = state.data.goals.filter((g) => g.id !== id);
    return { ok: true };
  },
  async listProjects() {
    await wait(250);
    if (real) return REAL_PROJECTS;
    if (lumen) return [{ key: 'SHOP', name: 'Lumen Shop', type: 'software' }, { key: 'HELP', name: 'Lumen Help Desk', type: 'service_desk' }];
    if (/[?&]oneproj\b/.test(flags)) return [{ key: 'SHOP', name: 'Lumen Shop', type: 'software' }, { key: 'HELP', name: 'Customer Help Desk', type: 'service_desk' }];
    return [
      { key: 'MOB', name: 'Mobile App', type: 'software' },
      { key: 'PLAT', name: 'Platform', type: 'software' },
      { key: 'HELP', name: 'Customer Help Desk', type: 'service_desk' },
    ];
  },
  async seedDemo({ projectKey, force = false }) {
    await wait(300);
    if (seedStatus.state === 'running') return { started: false, status: seedStatus, trace: [tr('Demo data is already loading', 'Forge KVS · seed:status', projectKey, 'skipped')] };
    if (seedStatus.state === 'done' && seedStatus.projectKey === projectKey && !force) return { started: false, alreadySeeded: true, status: seedStatus, trace: [tr(`Demo data is already loaded in ${projectKey}`, 'Forge KVS · seed:status', projectKey, 'skipped')] };
    const failing = /[?&]seedfail\b/.test(flags) && !force && seedStatus.state !== 'error';
    const steps = ['Creating goals', 'Creating epics', 'Creating issues', 'Creating customer requests', 'Linking the first stars'];
    const total = 64;
    seedStatus = { state: 'running', step: steps[0], done: 0, total, projectKey };
    (async () => {
      for (let done = 0; done <= total; done += 4) {
        await wait(170);
        if (failing && done >= 24) {
          seedStatus = { state: 'error', step: 'Creating issues', done, total, projectKey, error: 'Jira rejected the issue type "Story" in this project.' };
          emit({ type: 'seed', ...seedStatus });
          return;
        }
        seedStatus = { state: 'running', step: steps[Math.min(steps.length - 1, Math.floor((done / total) * steps.length))], done, total, projectKey };
        emit({ type: 'seed', ...seedStatus });
      }
      state = build();
      history = buildHistory();
      // Like the seeder: scope the map to the demo project, Atlassian goals only with work.
      config = { projectKeys: [projectKey], atlassianGoals: 'linked' };
      seedStatus = { state: 'done', step: 'Done', done: total, total, projectKey };
      emit({ type: 'seed', ...seedStatus });
    })();
    return { started: true, trace: [tr(`Queued the demo data job for ${projectKey}`, 'Forge Events · Queue seed-queue', projectKey)] };
  },
  async seedStatus() {
    return seedStatus;
  },
};

export async function mockInvoke(name, payload) {
  const h = handlers[name];
  if (!h) return { error: { message: `Unknown resolver ${name}` } };
  if (/[?&]fail\b/.test(flags) && name === 'getStarmap') {
    await wait(400);
    return { error: { message: 'Jira search timed out. Try again in a moment.' } };
  }
  return h(payload || {});
}

export function mockSubscribe(channel, cb) {
  listeners.add(cb);
  return { unsubscribe: async () => listeners.delete(cb) };
}

// Fire a "live star" (a new Jira issue the trigger auto-linked).
export function mockLiveStar() {
  if (lumen) return lumenLiveStar();
  const k = 'RQ-88';
  if (allItems().some((x) => x.key === k)) return;
  const summary = 'Customers ask why refunds take 10 days';
  state.data.issues.push({ key: k, summary, description: '', epicKey: null, goalIds: ['g-support'], status: 'To Do', assignee: 'Noor Haddad', updated: new Date().toISOString(), linkedBy: 'auto', linkConfidence: 0.87, linkReasons: ['Shares "refund", "support", "tickets" with this goal'] });
  // Like the trigger: every automatic link is stored as a one-item batch so it can be undone.
  const batchId = `b${++bump}`;
  batches.set(batchId, [{ key: k, prevGoalIds: [], newGoalIds: ['g-support'] }]);
  emit({ type: 'star', trigger: 'avi:jira:created:issue', key: k, summary, goalId: 'g-support', goalName: 'Reduce support load', confidence: 0.87, action: 'auto', reasons: ['Shares "refund", "support", "tickets" with this goal'], batchId, via: 'direct' });
}

// Lumen mode: the issue a judge creates on a live site, scored by the real engine.
function lumenLiveStar(summary = 'Page on-call when platform uptime drops below 99.95%') {
  const k = 'IS-102';
  if (allItems().some((x) => x.key === k)) return;
  const issue = { key: k, summary, description: '', epicKey: null, goalIds: [], status: 'To Do', assignee: 'Rosa Jimenez', updated: DEMO_NOW };
  state.data.issues.push(issue);
  const s = analyze(scoped().data, { now: DEMO_NOW }).items.find((x) => x.key === k)?.suggestion;
  const base = { type: 'star', trigger: 'avi:jira:created:issue', key: k, summary, goalId: s?.goalId || null, goalName: s?.goalName || null, confidence: s?.confidence || 0, reasons: s?.reasons || [], via: 'direct' };
  if (!s || s.action !== 'auto') return emit({ ...base, action: s?.action || 'none' });
  Object.assign(issue, { goalIds: [s.goalId], linkedBy: 'auto', linkConfidence: s.confidence, linkReasons: s.reasons });
  const batchId = `b${++bump}`;
  batches.set(batchId, [{ key: k, prevGoalIds: [], newGoalIds: [s.goalId] }]);
  emit({ ...base, action: 'auto', batchId });
}

if (typeof window !== 'undefined') {
  window.__starmapMock = { emit, liveStar: mockLiveStar };
  if (!empty && !real && !/[?&]nolive\b/.test(flags)) setTimeout(mockLiveStar, 16000);
}
