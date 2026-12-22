import Icon, { STATE_ICON } from './Icon.jsx';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call, subscribe, openIssue, isMock, onTrace } from './api.js';
import { layout as computeLayout } from './layout.js';
import { recompute, withLinks, withoutLinks, addItem, subline } from './model.js';
import { useCountUp, useReducedMotion } from './hooks.js';
import StarCanvas from './StarCanvas.jsx';
import GoalPanel from './GoalPanel.jsx';
import TimeLapse from './TimeLapse.jsx';
import QuestionsTray from './QuestionsTray.jsx';
import Toasts from './Toasts.jsx';
import Legend from './Legend.jsx';
import EmptyState, { GoalForm, SeedProgress } from './EmptyState.jsx';
import ScopePopover, { scopeSummary } from './Scope.jsx';
import ActivityPanel, { ActivityButton } from './Activity.jsx';
import NowTry from './NowTry.jsx';

const CHANNEL = 'starmap-events';
const PENDING_MS = 90000; // keep optimistic changes until Jira search catches up
const STAGGER = 120;

const LOG_MAX = 200; // evidence-log entries kept in memory
const TRY_DISMISSED = 'starmap:nowtry:dismissed';
const RT_IN = 'Forge Realtime · subscribeGlobal starmap-events';
const PROP_API = (k) => `Jira REST · PUT /rest/api/3/issue/${k}/properties/starmap`;
const readFlag = (k) => {
  try {
    return window.localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
const EMPTY_ANALYSIS = { score: 0, goals: [], items: [], strays: [], autoFixes: [], questions: [], darkGoals: [], atRiskGoals: [] };

// Product mark: a goal with linked work, drawn in the brand colour.
function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="sm-logo">
      <rect width="32" height="32" rx="6" className="sm-logo-bg" />
      <path d="M9 22 16 12l7 9" className="sm-logo-line" />
      <rect x="11.5" y="8.5" width="9" height="7" rx="2" className="sm-logo-fg" />
      <circle cx="9" cy="22.5" r="2.2" className="sm-logo-fg" />
      <circle cx="23" cy="21.5" r="2.2" className="sm-logo-fg" />
    </svg>
  );
}

// "Alignment 59%" with a plain progress bar.
function ScoreBar({ value }) {
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className="sm-scorebar" aria-hidden="true">
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

function Brand() {
  return (
    <div className="sm-brand">
      <Logo />
      <div>
        <h1>Starmap</h1>
        <p className="sm-tagline">Every task, mapped to why it matters</p>
      </div>
    </div>
  );
}

// Small "+29 since heal" / "-4 this week" chip next to the score.
function DeltaChip({ value, label }) {
  if (value == null || !Number.isFinite(value) || value === 0) return null;
  const up = value > 0;
  return (
    <span className={`sm-delta${up ? ' sm-delta-up' : ' sm-delta-down'}`}>
      <Icon name={up ? 'chevronUp' : 'chevronDown'} size={12} />
      {up ? '+' : '\u2212'}{Math.abs(value)} {label}
    </span>
  );
}

function Skeleton() {
  return (
    <div className="sm-app">
      <header className="sm-header">
        <Brand />
        <div className="sm-skel sm-skel-score" />
        <div className="sm-skel sm-skel-btn" />
      </header>
      <main className="sm-main">
        <div className="sm-map sm-map-loading" role="status" aria-label="Loading the map">
          {/* Skeleton constellations: a card with a few dots around it. */}
          <div className="sm-skel-cards" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="sm-skel-cluster" style={{ animationDelay: `${i * 120}ms` }}>
                {[[-18, -14], [212, 6], [190, 70], [-10, 76], [100, -22], [60, 92]].map(([x, y], k) => (
                  <span key={k} className="sm-skel sm-skel-dot" style={{ left: x, top: y }} />
                ))}
                <div className="sm-skel sm-skel-card" />
              </div>
            ))}
          </div>
          <p className="sm-loading-text">Loading your goals and work{'\u2026'}</p>
        </div>
      </main>
    </div>
  );
}

function normalize(res) {
  const analysis = { ...EMPTY_ANALYSIS, ...(res?.analysis || {}) };
  for (const k of Object.keys(EMPTY_ANALYSIS)) if (k !== 'score' && !Array.isArray(analysis[k])) analysis[k] = [];
  return {
    analysis,
    data: { goals: [], epics: [], issues: [], requests: [], ...(res?.data || {}) },
    history: Array.isArray(res?.history) ? res.history : [],
    siteUrl: res?.siteUrl || '',
    config: res?.config || null,
    twg: res?.data?.twg || null,
    seed: res?.seed || null,
  };
}

// "Atlassian Goals · 17 via Teamwork Graph". Notes / reasons live in its tooltip; an
// unavailable graph is a quiet chip, never an error banner.
function TwgChip({ twg }) {
  if (!twg) return null;
  let text;
  let tip;
  let tone = '';
  if (twg.mode === 'none') {
    text = 'Atlassian goals hidden';
    tip = 'Atlassian goals are hidden in the current scope. Change it under Scope.';
    tone = ' sm-twg-off';
  } else if (!twg.available) {
    text = 'Atlassian goals unavailable';
    tip = twg.reason || 'Teamwork Graph could not be read right now. Starmap goals still work.';
    tone = ' sm-twg-off';
  } else {
    const n = twg.count || 0;
    if (!n && !twg.total) return null; // nothing to say
    if (!n) tone = ' sm-twg-off';
    text = !n ? `${twg.total} Atlassian goals outside scope` : twg.mode === 'linked' && twg.total > n ? `${n} of ${twg.total} Atlassian goals` : `${n} Atlassian goals`;
    const notes = (twg.notes || []).filter(Boolean);
    tip = [
      'Read from Teamwork Graph.',
      twg.mode === 'linked' ? 'Showing Atlassian goals that work in scope contributes to.' : 'Showing every active Atlassian goal you can see.',
      'Read-only: Starmap never changes Atlassian goals.',
      ...notes,
    ].join('\n');
  }
  return (
    <span className={`sm-twg${tone}`} tabIndex={0} aria-describedby="sm-twg-tip">
      <Icon name="goal" size={14} className="sm-twg-mark" />
      {text}
      <span id="sm-twg-tip" role="tooltip" className="sm-tip">{tip}</span>
    </span>
  );
}

export default function App() {
  const reduced = useReducedMotion();
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [payload, setPayload] = useState(null);
  const [banner, setBanner] = useState(null);
  const [selected, setSelected] = useState(null);
  const [autoMeta, setAutoMeta] = useState(() => new Map());
  const [delays, setDelays] = useState(() => new Map());
  const [spawnFrom, setSpawnFrom] = useState(() => new Map());
  const [spawnKeys, setSpawnKeys] = useState(() => new Set());
  const [ghost, setGhost] = useState(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);
  const [rescue, setRescue] = useState(null);
  const [rescueLoading, setRescueLoading] = useState(false);
  const [ignite, setIgnite] = useState(null);
  const [timeIdx, setTimeIdx] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [busyQ, setBusyQ] = useState(() => new Set());
  const [healing, setHealing] = useState(false);
  const [scoreDur, setScoreDur] = useState(1200);
  const [seed, setSeed] = useState(null);
  const [goalForm, setGoalForm] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [projects, setProjects] = useState(null);
  const [mapSize, setMapSize] = useState(null);
  // Score change from the last heal in this session, for the header's delta chip.
  const [healDelta, setHealDelta] = useState(null);
  // Evidence log (Activity panel): newest first, collapsed by default.
  const [log, setLog] = useState([]);
  const [activityOpen, setActivityOpen] = useState(false);
  const [unseen, setUnseen] = useState(0);
  // "Now try" progress for this session; dismissal is remembered on this browser.
  const [tour, setTour] = useState({ healed: false, openedDark: false, created: false, live: false });
  const [tryDismissed, setTryDismissed] = useState(() => readFlag(TRY_DISMISSED));
  const markTour = useCallback((k) => setTour((t) => (t[k] ? t : { ...t, [k]: true })), []);
  const onMapResize = useCallback((sz) => setMapSize((cur) => (cur && cur.width === sz.width && cur.height === sz.height ? cur : sz)), []);

  const positions = useRef(new Map());
  const seenAuto = useRef(new Set());
  const ourBatches = useRef(new Set());
  const pending = useRef({ links: new Map(), unlinks: new Map(), items: new Map() });
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // ---------- toasts & errors ----------
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((list) => [...list.slice(-3), { id, ...(typeof t === 'string' ? { text: t } : t) }]);
      setTimeout(() => dismiss(id), (typeof t === 'object' && t.ttl) || 5000);
    },
    [dismiss],
  );
  const showError = useCallback((e, retry) => setBanner({ message: e?.message || String(e), retry }), []);

  // ---------- evidence log ----------
  const logUid = useRef(0);
  const addLog = useCallback((entries) => {
    const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
    if (!list.length) return;
    // A trace arrives oldest first; the log reads newest first.
    const stamped = list.map((e) => ({ state: 'ok', at: new Date().toISOString(), id: null, ...e, uid: ++logUid.current })).reverse();
    setLog((cur) => [...stamped, ...cur].slice(0, LOG_MAX));
    setUnseen((n) => n + list.length);
  }, []);
  // Subscribe before the first load so its trace (Jira search + Teamwork Graph) is logged.
  // (Effects run in order, and the load below resolves asynchronously after this one.)
  useEffect(() => onTrace((entries) => addLog(entries)), [addLog]);
  const toggleActivity = useCallback(() => {
    setActivityOpen((o) => !o);
    setUnseen(0);
  }, []);
  const closeActivity = useCallback(() => setActivityOpen(false), []);

  // ---------- loading ----------
  const applyPending = useCallback((p) => {
    const now = Date.now();
    let a = p.analysis;
    const { links, unlinks, items } = pending.current;
    for (const [k, v] of items) {
      if (v.until < now) items.delete(k);
      else if (!a.items.some((it) => it.key === k)) a = addItem(a, v.item);
    }
    const toLink = [];
    for (const [k, v] of links) {
      if (v.until < now) links.delete(k);
      else if (a.items.some((it) => it.key === k && !(it.goalIds || []).includes(v.goalId))) toLink.push({ key: k, goalId: v.goalId });
    }
    if (toLink.length) a = withLinks(a, toLink);
    const toUnlink = [];
    const sugg = new Map();
    for (const [k, v] of unlinks) {
      if (v.until < now) unlinks.delete(k);
      else if (a.items.some((it) => it.key === k && (it.goalIds || []).length)) {
        toUnlink.push(k);
        if (v.suggestion) sugg.set(k, v.suggestion);
      }
    }
    if (toUnlink.length) a = withoutLinks(a, toUnlink, sugg);
    return { ...p, analysis: a };
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setStatus((s) => (s === 'ready' ? s : 'loading'));
      try {
        const res = await call('getStarmap');
        setPayload(applyPending(normalize(res)));
        // Seed status rides along so a reload mid-seed (or after a failed seed) shows it.
        // A finished seed from the past is not news, so only running/error are surfaced.
        const sd = res?.seed;
        if (sd && (sd.state === 'running' || sd.state === 'error')) setSeed(sd);
        setStatus('ready');
        setLoadError(null);
      } catch (e) {
        if (silent) return;
        setLoadError(e.message);
        setStatus((s) => (s === 'ready' ? s : 'error'));
        if (status === 'ready') showError(e, () => load());
      }
    },
    [applyPending, showError, status],
  );

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshSoon = useRef(null);
  const softRefresh = useCallback(
    (ms = 2500) => {
      clearTimeout(refreshSoon.current);
      refreshSoon.current = setTimeout(() => load({ silent: true }), ms);
    },
    [load],
  );

  // ---------- derived ----------
  const analysis = payload?.analysis || EMPTY_ANALYSIS;
  const data = payload?.data;
  const history = payload?.history || [];
  const config = payload?.config || null;
  const twg = payload?.twg || null;
  const projectNames = useMemo(() => new Map((projects || []).map((p) => [p.key, p.name])), [projects]);
  // Project names for the scope line (only needed when the scope names projects).
  const needNames = !!config?.projectKeys?.length && !projects;
  useEffect(() => {
    if (!needNames) return;
    call('listProjects').then((l) => setProjects(l || [])).catch(() => {});
  }, [needNames]);
  const closeScope = useCallback(() => setScopeOpen(false), []);

  // Layout is computed in the map's real pixel size, once it has been measured.
  const layout = useMemo(() => {
    if (!mapSize) return null;
    const l = computeLayout(analysis, data, positions.current, mapSize);
    const next = new Map();
    for (const n of l.nodes) if (n.kind !== 'goal') next.set(n.key, { x: n.x, y: n.y });
    positions.current = next;
    return l;
  }, [analysis, data, mapSize]);

  const srcByKey = useMemo(() => {
    const m = new Map();
    for (const e of data?.epics || []) m.set(e.key, e);
    for (const i of data?.issues || []) m.set(i.key, i);
    return m;
  }, [data]);

  const viewingPast = timeIdx != null && history[timeIdx];
  const goalStates = useMemo(() => {
    const m = new Map();
    for (const g of analysis.goals) m.set(g.id, viewingPast ? history[timeIdx].goals?.[g.id] || g.state : g.state);
    return m;
  }, [analysis.goals, viewingPast, history, timeIdx]);

  const scoreTarget = viewingPast ? history[timeIdx].score : analysis.score;
  const displayScore = useCountUp(scoreTarget, viewingPast ? 160 : scoreDur, reduced);

  const selectedGoal = analysis.goals.find((g) => g.id === selected) || null;
  const selectedItems = useMemo(() => (selected ? analysis.items.filter((it) => (it.goalIds || []).includes(selected)) : []), [analysis.items, selected]);
  const evidence = useMemo(() => {
    if (!rescue) return null;
    const keys = [...new Set(rescue.suggestions?.flatMap((s) => s.evidenceKeys || []) || [])];
    return { goalId: rescue.goalId, keys };
  }, [rescue]);

  const setAnalysis = useCallback((fn) => setPayload((p) => (p ? { ...p, analysis: fn(p.analysis) } : p)), []);

  const clearAnimLater = (ms) =>
    later(() => {
      setDelays(new Map());
      setScoreDur(1200);
    }, ms);

  // ---------- heal ----------
  async function heal() {
    if (healing) return;
    setHealing(true);
    setTimeIdx(null);
    setSelected(null);
    setGhost(null);
    let res;
    try {
      res = await call('heal', {});
    } catch (e) {
      setHealing(false);
      showError(e, heal);
      return;
    }
    const applied = res?.applied || [];
    if (!applied.length) {
      setHealing(false);
      toast({ text: 'Nothing is confident enough to link on its own. Check the questions instead.', icon: 'info' });
      return;
    }
    ourBatches.current.add(res.batchId);
    markTour('healed');
    if (typeof res.scoreBefore === 'number' && typeof res.scoreAfter === 'number') setHealDelta(res.scoreAfter - res.scoreBefore);
    const n = applied.length;
    const total = reduced ? 0 : (n - 1) * STAGGER + 1300;
    setDelays(new Map(applied.map((a, i) => [a.key, reduced ? 0 : i * STAGGER])));
    setScoreDur(reduced ? 0 : total);
    setAutoMeta((m) => {
      const x = new Map(m);
      for (const a of applied) x.set(a.key, { goalId: a.goalId, goalName: a.goalName, confidence: a.confidence, reasons: a.reasons || [], batchId: res.batchId });
      return x;
    });
    const until = Date.now() + PENDING_MS;
    for (const a of applied) {
      pending.current.links.set(a.key, { goalId: a.goalId, until });
      pending.current.unlinks.delete(a.key);
    }
    setAnalysis((a) => {
      const next = withLinks(a, applied.map((x) => ({ key: x.key, goalId: x.goalId })));
      return typeof res.scoreAfter === 'number' ? { ...next, score: res.scoreAfter } : next;
    });
    later(() => {
      toast({
        text: `Linked ${n} item${n === 1 ? '' : 's'} to goals. Alignment ${res.scoreBefore != null ? `${res.scoreBefore}% \u2192 ` : ''}${res.scoreAfter ?? ''}%`,
        icon: 'link',
        tone: 'success',
        ttl: 12000,
        action: { label: 'Undo', fn: () => undoBatch(res.batchId, applied) },
      });
      setHealing(false);
    }, Math.min(total, 1800));
    clearAnimLater(total + 400);
    softRefresh(total + 3000);
  }

  async function undoBatch(batchId, applied) {
    try {
      await call('undoHeal', { batchId });
    } catch (e) {
      showError(e, () => undoBatch(batchId, applied));
      return;
    }
    const keys = applied.map((a) => a.key);
    const n = keys.length;
    setHealDelta(null);
    const sugg = new Map(applied.map((a) => [a.key, { goalId: a.goalId, goalName: a.goalName, confidence: a.confidence, reasons: a.reasons, action: 'auto', alternatives: [] }]));
    const until = Date.now() + PENDING_MS;
    for (const k of keys) {
      pending.current.links.delete(k);
      pending.current.unlinks.set(k, { until, suggestion: sugg.get(k) });
    }
    const total = reduced ? 0 : (n - 1) * 50 + 1300;
    setDelays(new Map(keys.map((k, i) => [k, reduced ? 0 : (n - 1 - i) * 50])));
    setScoreDur(reduced ? 0 : total);
    setAutoMeta((m) => {
      const x = new Map(m);
      keys.forEach((k) => x.delete(k));
      return x;
    });
    setAnalysis((a) => withoutLinks(a, keys, sugg));
    toast({ text: `Undone. ${n} item${n === 1 ? '' : 's'} moved back to Not linked.`, icon: 'undo' });
    clearAnimLater(total + 400);
    softRefresh(total + 3000);
  }

  async function undoOne(key, goalId) {
    try {
      await call('unlinkItem', { key, goalId });
    } catch (e) {
      showError(e, () => undoOne(key, goalId));
      return;
    }
    const meta = autoMeta.get(key);
    const sug = meta ? { goalId: meta.goalId, goalName: meta.goalName, confidence: meta.confidence, reasons: meta.reasons, action: 'ask', alternatives: [] } : null;
    pending.current.links.delete(key);
    pending.current.unlinks.set(key, { until: Date.now() + PENDING_MS, suggestion: sug });
    setAutoMeta((m) => {
      const x = new Map(m);
      x.delete(key);
      return x;
    });
    setAnalysis((a) => withoutLinks(a, [key], sug ? new Map([[key, sug]]) : new Map()));
    toast({ text: `Unlinked ${key}.`, icon: 'undo' });
    softRefresh();
  }

  async function linkStray(key, goalId, sug) {
    try {
      await call('linkItem', { key, goalId });
    } catch (e) {
      showError(e, () => linkStray(key, goalId, sug));
      return;
    }
    pending.current.unlinks.delete(key);
    pending.current.links.set(key, { goalId, until: Date.now() + PENDING_MS });
    setAnalysis((a) => withLinks(a, [{ key, goalId }]));
    toast({ text: `Linked ${key} to ${sug?.goalName || 'goal'}.`, icon: 'check', tone: 'success' });
    softRefresh();
  }

  async function answer(q, accept) {
    setBusyQ((s) => new Set(s).add(q.key));
    try {
      await call('answerQuestion', { key: q.key, goalId: q.suggestion.goalId, accept });
      if (accept) {
        pending.current.links.set(q.key, { goalId: q.suggestion.goalId, until: Date.now() + PENDING_MS });
        setAnalysis((a) => withLinks(a, [{ key: q.key, goalId: q.suggestion.goalId }]));
        toast({ text: `Linked ${q.key} to ${q.suggestion.goalName}.`, icon: 'check', tone: 'success' });
      } else {
        setAnalysis((a) => recompute({ ...a, items: a.items.map((it) => (it.key === q.key ? { ...it, suggestion: { ...it.suggestion, action: 'none' } } : it)) }));
        toast({ text: `Got it. ${q.key} stays unlinked.` });
      }
      softRefresh(4000);
    } catch (e) {
      showError(e, () => answer(q, accept));
    } finally {
      setBusyQ((s) => {
        const x = new Set(s);
        x.delete(q.key);
        return x;
      });
    }
  }

  // ---------- goal actions ----------
  function selectGoal(id) {
    setSelected((cur) => (cur === id ? null : id));
    if (analysis.goals.find((g) => g.id === id)?.state === 'dark') markTour('openedDark');
    if (rescue && rescue.goalId !== id) setRescue(null);
    if (ghost && ghost.goalId !== id) setGhost(null);
  }

  async function runWhatIf(goalId) {
    setWhatIfLoading(true);
    try {
      const res = await call('whatIf', { dropGoalId: goalId });
      setGhost({ goalId, ...res, keys: new Set(res?.orphanedItems || []) });
    } catch (e) {
      showError(e, () => runWhatIf(goalId));
    } finally {
      setWhatIfLoading(false);
    }
  }

  async function runRescue(goalId) {
    setRescueLoading(true);
    try {
      const res = await call('rescueGoal', { goalId });
      setRescue({ goalId, ...res });
    } catch (e) {
      showError(e, () => runRescue(goalId));
    } finally {
      setRescueLoading(false);
    }
  }

  function onEpicCreated(goal, key, s) {
    const g = layout?.byId.get(`g:${goal.id}`);
    const item = { key, type: 'epic', summary: s.title, active: true, goalIds: [goal.id], via: 'direct', suggestion: null };
    pending.current.items.set(key, { item, until: Date.now() + PENDING_MS });
    if (g) setSpawnFrom((m) => new Map(m).set(key, { x: g.x, y: g.y }));
    setSpawnKeys((s2) => new Set(s2).add(key));
    setAnalysis((a) => addItem(a, item));
    setIgnite(goal.id);
    setRescue(null);
    markTour('created');
    toast({ text: `Created ${key}. "${goal.name}" is on track again.`, icon: 'check', tone: 'success', ttl: 7000 });
    later(() => setIgnite(null), 2800);
    later(() => setSpawnKeys((s2) => { const x = new Set(s2); x.delete(key); return x; }), 3500);
    softRefresh(5000);
  }

  // ---------- live events ----------
  const onEventRef = useRef(null);
  const seenLog = useRef(new Set());
  // Log what a realtime event proves: which trigger fired, what it wrote, and that it arrived.
  const logEvent = (ev) => {
    if (ev.type === 'seed') {
      const tag = `seed:${ev.state}:${ev.at || ev.done}`;
      if ((ev.state !== 'done' && ev.state !== 'error') || seenLog.current.has(tag)) return;
      seenLog.current.add(tag);
      addLog(
        ev.state === 'done'
          ? { event: `Demo data ready in ${ev.projectKey || 'the chosen project'}`, api: 'Forge Events · seed-queue consumer', id: ev.projectKey || null }
          : { event: `Demo data job failed: ${ev.error || 'unknown error'}`, api: 'Forge Events · seed-queue consumer', id: ev.projectKey || null, state: 'failed' },
      );
      return;
    }
    if (ev.type === 'heal' && ev.batchId && !ourBatches.current.has(ev.batchId)) {
      addLog({ event: `Someone else healed ${ev.count || 'some'} links`, api: RT_IN, id: ev.batchId });
      return;
    }
    if (ev.type !== 'star' || !ev.key || !ev.trigger) return; // our own epic creation is logged by its resolver
    const tag = `star:${ev.key}:${ev.action}:${ev.batchId || ''}`;
    if (seenLog.current.has(tag)) return;
    seenLog.current.add(tag);
    const verb = ev.trigger.includes('created') ? 'created' : 'updated';
    const pct = ev.confidence != null ? ` (${Math.round(ev.confidence * 100)}%)` : '';
    const out = [{ event: `Jira issue ${ev.key} ${verb}: "${String(ev.summary || '').slice(0, 80)}"`, api: `Forge trigger · ${ev.trigger}`, id: ev.key }];
    if (ev.action === 'auto') out.push({ event: `Linked ${ev.key} to ${ev.goalName} on its own${pct}`, api: PROP_API(ev.key), id: ev.batchId ? `${ev.key} · batch ${ev.batchId}` : ev.key });
    else if (ev.action === 'ask') out.push({ event: `${ev.key} is a close call with ${ev.goalName}: asking instead of linking`, api: 'Starmap engine', id: ev.key, state: 'skipped' });
    else if (ev.action === 'linked') out.push({ event: `${ev.key} was already linked to ${ev.goalName || 'a goal'}`, api: 'Starmap engine', id: ev.key, state: 'skipped' });
    else out.push({ event: `${ev.key} matches no goal well enough: left alone`, api: 'Starmap engine', id: ev.key, state: 'skipped' });
    out.push({ event: 'Live update reached this map', api: RT_IN, id: ev.key });
    addLog(out);
    if (verb === 'created') markTour('live');
  };

  onEventRef.current = (ev) => {
    if (!ev || typeof ev !== 'object') return;
    logEvent(ev);
    if (ev.type === 'seed') {
      setSeed(ev);
      if (ev.state === 'done') {
        toast({ text: 'Your demo universe is ready.', icon: 'check', tone: 'success' });
        load();
      }
      return;
    }
    if (ev.type === 'heal') {
      if (!ourBatches.current.has(ev.batchId)) softRefresh(1500);
      return;
    }
    // Someone (here, in the issue panel, or via Rovo) changed links or goals: re-read.
    // Our own optimistic changes survive the refresh through the pending maps.
    if (ev.type === 'undo' || ev.type === 'answer' || ev.type === 'link' || ev.type === 'goal') {
      softRefresh(1500);
      return;
    }
    if (ev.type !== 'star' || !ev.key || !payload) return;
    // Only a NEW automatic link ('auto') is news worth a flying star, a toast and Undo.
    // 'linked' (already linked), 'ask' (lands in the questions tray), 'none', 'created'
    // just re-read quietly.
    if (ev.action !== 'auto' || !ev.goalId) {
      softRefresh(2000);
      return;
    }
    const seenKey = `${ev.key}:${ev.goalId}:${ev.batchId || ''}`;
    if (seenAuto.current.has(seenKey)) return; // duplicate delivery
    seenAuto.current.add(seenKey);
    const pct = ev.confidence != null ? ` (${Math.round(ev.confidence * 100)}%)` : '';
    // A new item grows out of its goal card.
    const gNode = layout?.byId.get(`g:${ev.goalId}`);
    const from = gNode ? { x: gNode.x, y: gNode.y } : null;
    const reasons = ev.reasons?.length ? ev.reasons : [`Matched to "${ev.goalName}" the moment it was created`];
    const item = { key: ev.key, type: 'issue', summary: ev.summary || ev.key, active: true, goalIds: [ev.goalId], via: 'direct', suggestion: null };
    const known = payload.analysis.items.some((it) => it.key === ev.key);
    if (!known) {
      // Brand new item: fly it in from the edge of the sky.
      pending.current.items.set(ev.key, { item, until: Date.now() + PENDING_MS });
      if (from) setSpawnFrom((m) => new Map(m).set(ev.key, from));
      setSpawnKeys((st) => new Set(st).add(ev.key));
    }
    pending.current.unlinks.delete(ev.key);
    pending.current.links.set(ev.key, { goalId: ev.goalId, until: Date.now() + PENDING_MS });
    setDelays((d) => new Map(d).set(ev.key, reduced ? 0 : 350));
    setAutoMeta((m) => new Map(m).set(ev.key, { goalId: ev.goalId, goalName: ev.goalName, confidence: ev.confidence, reasons, batchId: ev.batchId }));
    // Existing stray: link in place. New: add it.
    setAnalysis((an) => (an.items.some((it) => it.key === ev.key) ? withLinks(an, [{ key: ev.key, goalId: ev.goalId }]) : addItem(an, item)));
    const applied = [{ key: ev.key, goalId: ev.goalId, goalName: ev.goalName, confidence: ev.confidence, reasons }];
    toast({
      text: `New: ${ev.key} \u2192 ${ev.goalName}${pct}`,
      icon: 'link',
      ttl: 10000,
      // Every automatic link is undoable: the trigger stores it as a one-item heal batch.
      action: { label: 'Undo', fn: () => (ev.batchId ? undoBatch(ev.batchId, applied) : undoOne(ev.key, ev.goalId)) },
    });
    later(() => {
      setSpawnKeys((st) => { const x = new Set(st); x.delete(ev.key); return x; });
      setDelays((d) => { const x = new Map(d); x.delete(ev.key); return x; });
    }, 4000);
  };

  useEffect(() => {
    let unsub = () => {};
    let alive = true;
    subscribe(CHANNEL, (ev) => onEventRef.current?.(ev)).then((u) => {
      if (alive) unsub = u;
      else u();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // Retry a failed seed for the same project (the error card's Retry button).
  const retrySeed = useCallback(async () => {
    if (!seed?.projectKey) return;
    try {
      const res = await call('seedDemo', { projectKey: seed.projectKey });
      setSeed(res?.started === false && res.status ? res.status : { state: 'running', step: 'Starting', done: 0, total: 0, projectKey: seed.projectKey });
    } catch (e) {
      showError(e);
    }
  }, [seed?.projectKey, showError]);

  // Seed polling (realtime is the fast path; polling is the safety net).
  useEffect(() => {
    if (!seed || seed.state !== 'running') return undefined;
    const t = setInterval(async () => {
      try {
        const s = await call('seedStatus');
        if (s) {
          setSeed(s);
          if (s.state === 'done') load();
        }
      } catch {
        /* keep polling */
      }
    }, 2500);
    return () => clearInterval(t);
  }, [seed?.state, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc closes the innermost layer.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || activityOpen) return;
      if (goalForm) setGoalForm(false);
      else if (ghost) setGhost(null);
      else if (selected) setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goalForm, ghost, selected, activityOpen]);

  const openJira = useCallback(
    async (key) => {
      const ok = await openIssue(key);
      if (!ok) toast(isMock ? `Would open ${key} in Jira (demo mode).` : `Could not open ${key}.`);
    },
    [toast],
  );

  // ---------- render ----------
  if (status === 'loading' && !payload) return <Skeleton />;

  const bannerEl = banner && (
    <div className="sm-banner" role="alert">
      <Icon name="alert" className="sm-banner-icon" />
      <span className="sm-banner-text">{banner.message}</span>
      {banner.retry && (
        <button
          className="sm-btn sm-btn-sm"
          onClick={() => {
            const r = banner.retry;
            setBanner(null);
            r();
          }}
        >
          Retry
        </button>
      )}
      <button className="sm-icon-btn" onClick={() => setBanner(null)} aria-label="Dismiss error">
        <Icon name="close" size={14} />
      </button>
    </div>
  );

  if (status === 'error' && !payload) {
    return (
      <div className="sm-app">
        <header className="sm-header">
          <Brand />
        </header>
        <main className="sm-main">
          <div className="sm-map sm-map-loading">
            <div className="sm-error-card" role="alert">
              <h2>Starmap could not load your goals</h2>
              <p>{loadError}</p>
              <button className="sm-btn sm-btn-primary" onClick={() => load()}>
                Try again
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isEmpty = !analysis.goals.length;
  const healCount = analysis.autoFixes.length;
  const questions = analysis.questions.filter((q) => q.suggestion?.goalName);
  const viewingDate = viewingPast ? history[timeIdx].date : null;
  // With no active work at all, a percentage would mislead: show a dash instead.
  const noWork = !analysis.items.some((it) => it.active);
  const shownScore = noWork ? '\u2013' : Math.round(displayScore || 0);
  // "Sample data": the map is scoped to exactly the project the demo was loaded into.
  const seedInfo = payload?.seed;
  const demoKey = seedInfo?.state === 'done' && config?.projectKeys?.length === 1 && config.projectKeys[0] === seedInfo.projectKey ? seedInfo.projectKey : null;
  // "Now try": the core moment, step by step. A step with nothing to act on counts as done.
  const darkGoal = analysis.goals.find((g) => g.state === 'dark') || null;
  const darkOpen = !!selectedGoal && selectedGoal.state === 'dark';
  const trySteps = [
    { id: 'heal', label: 'Heal links', done: tour.healed || !healCount, action: { label: `Heal ${healCount}`, fn: heal, disabled: healing } },
    {
      id: 'open',
      label: 'Open the goal with no work',
      done: tour.openedDark || !darkGoal,
      action: darkGoal ? { label: `Open \u201C${darkGoal.name}\u201D`, fn: () => selectGoal(darkGoal.id) } : null,
    },
    {
      id: 'rescue',
      label: 'Rescue it, then Create epic',
      done: tour.created || !darkGoal,
      action: darkGoal && !(darkOpen && (rescue || rescueLoading)) ? { label: 'Rescue', fn: () => { if (!darkOpen) selectGoal(darkGoal.id); runRescue(darkGoal.id); } } : null,
    },
    { id: 'live', label: 'Create a Jira issue and watch it link itself', done: tour.live },
  ];
  const tryProgress = tour.healed || tour.openedDark || tour.created || tour.live;
  const showTry = !isEmpty && !tryDismissed && !viewingDate && (!!demoKey || healCount > 0 || tryProgress);
  const dismissTry = () => {
    setTryDismissed(true);
    try {
      window.localStorage.setItem(TRY_DISMISSED, '1');
    } catch {
      /* private mode: dismissed for this session only */
    }
  };
  // Week-on-week change, when at least 8 daily snapshots exist.
  const weekDelta = history.length > 7 ? analysis.score - history[history.length - 8].score : null;

  return (
    <div className={`sm-app${reduced ? ' sm-reduced' : ''}`}>
      <header className="sm-header">
        <Brand />
        {!isEmpty && (
          <div className="sm-score" aria-live="polite" aria-label={`Alignment ${scoreTarget}%${viewingDate ? ` on ${viewingDate}` : ''}`}>
            <span className="sm-score-num">
              {shownScore}
              {!noWork && <small>%</small>}
            </span>
            <div className="sm-score-side">
              <div className="sm-score-row">
                <span className="sm-score-label">Alignment</span>
                {viewingDate ? (
                  <span className="sm-past-tag">on {new Date(`${viewingDate}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                ) : noWork ? null : healDelta ? (
                  <DeltaChip value={healDelta} label="since heal" />
                ) : (
                  <DeltaChip value={weekDelta} label="this week" />
                )}
              </div>
              <ScoreBar value={noWork ? 0 : displayScore} />
              <div className="sm-subline">
                {viewingDate ? 'Showing a past day. Go back to today to make changes.' : subline(analysis)}
                {config && (
                  <>
                    {' \u00B7 '}
                    <button className="sm-scope-line" onClick={() => setScopeOpen(true)} title="Change what the map covers">
                      {scopeSummary(config, projectNames)}
                    </button>
                    {demoKey && (
                      <span className="sm-lozenge sm-loz-sample" title={`Created by \u201CLoad demo data\u201D in ${demoKey}. The sample issues carry the label starmap-demo.`}>
                        Sample data
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        {isEmpty && config && (
          <button className="sm-scope-line sm-scope-line-solo" onClick={() => setScopeOpen(true)} title="Change what the map covers">
            Scope: {scopeSummary(config, projectNames)}
          </button>
        )}
        <div className="sm-actions">
          <TwgChip twg={twg} />
          <span className="sm-live" title="Updates arrive live as work is created in Jira">
            <span className="sm-live-dot" aria-hidden="true" /> Live
          </span>
          <div className="sm-act-wrap">
            <ActivityButton open={activityOpen} unseen={unseen} onToggle={toggleActivity} />
            {activityOpen && <ActivityPanel entries={log} onClose={closeActivity} demoMode={isMock} />}
          </div>
          <div className="sm-btn-group">
          <div className="sm-scope-wrap">
            <button className="sm-btn sm-scope-btn" onClick={() => setScopeOpen((o) => !o)} aria-expanded={scopeOpen} aria-haspopup="dialog">
              Scope
            </button>
            {scopeOpen && (
              <ScopePopover
                config={config}
                projects={projects}
                onProjects={setProjects}
                onClose={closeScope}
                onSaved={(c) => {
                  setScopeOpen(false);
                  setPayload((p) => (p ? { ...p, config: c } : p));
                  setSelected(null);
                  setGhost(null);
                  setRescue(null);
                  toast({ text: `Scope: ${scopeSummary(c, projectNames)}`, icon: 'info' });
                  load();
                }}
                onSeedStarted={(st) => setSeed(st || { state: 'running', step: 'Starting', done: 0, total: 0 })}
                onReload={() => load()}
                onError={showError}
              />
            )}
          </div>
          {!isEmpty && (
            <button className="sm-btn" onClick={() => setGoalForm(true)}>
              New goal
            </button>
          )}
          </div>
          {!isEmpty && (
            <button className="sm-btn sm-btn-primary sm-heal" onClick={heal} disabled={healing || !healCount || !!viewingDate} aria-describedby="heal-hint">
              <Icon name="link" /> {healing ? 'Linking\u2026' : healCount ? 'Heal links' : 'Nothing to heal'}
              {healCount > 0 && !healing && <span className="sm-count">{healCount}</span>}
            </button>
          )}
          <span id="heal-hint" className="sm-sr">Links work that is not linked to a goal to the goal it most likely serves, when Starmap is confident. Every link is explained and can be undone.</span>
        </div>
      </header>

      {isEmpty ? (
        <main className="sm-main">
          {bannerEl}
          <EmptyState
            seedStatus={seed}
            onSeedStarted={(st) => setSeed(st || { state: 'running', step: 'Starting', done: 0, total: 0 })}
            onRetrySeed={retrySeed}
            onReload={() => load()}
            onGoalSaved={(g) => {
              toast({ text: `Goal "${g.name}" created.`, icon: 'check', tone: 'success' });
              load();
            }}
            onError={showError}
          />
        </main>
      ) : (
        <>
          {showTry && <NowTry steps={trySteps} onDismiss={dismissTry} projectKey={demoKey} />}
          <main className={`sm-main${selectedGoal ? ' sm-has-panel' : ''}`}>
            <StarCanvas
              layout={layout}
              onResize={onMapResize}
              goals={analysis.goals}
              goalStates={goalStates}
              selectedGoalId={selected}
              onSelectGoal={selectGoal}
              autoMeta={autoMeta}
              delays={delays}
              spawnFrom={spawnFrom}
              spawnKeys={spawnKeys}
              ghost={ghost}
              evidence={evidence}
              igniteGoalId={ignite}
              onUndoLink={undoOne}
              onOpenIssue={openJira}
              onLinkStray={linkStray}
              healCount={healCount}
              totalItems={analysis.items.length}
            >
              {!analysis.items.length && (
                <div className="sm-map-note" onClick={(e) => e.stopPropagation()}>
                  <Icon name="info" className="sm-map-note-icon" />
                  <div>
                    <strong>Your goals are ready. No work is in scope yet.</strong>
                    <p>When work items are created in the projects you chose, Starmap links them to these goals live.</p>
                  </div>
                  <button className="sm-btn sm-btn-sm" onClick={() => setScopeOpen(true)}>
                    Change scope
                  </button>
                </div>
              )}
              {bannerEl}
              {ghost && (
                <div className="sm-ghost-banner" role="status" onClick={(e) => e.stopPropagation()}>
                  <Icon name="risk" className="sm-ghost-icon" />
                  <span>
                    Preview: without <strong>{analysis.goals.find((g) => g.id === ghost.goalId)?.name}</strong>, {ghost.orphanedItems?.length || 0} items lose their goal
                    {typeof ghost.scoreAfter === 'number' ? (
                      <>
                        {' '}and alignment goes from {analysis.score}% to <strong>{ghost.scoreAfter}%</strong>
                      </>
                    ) : null}
                    .
                  </span>
                  <button className="sm-btn sm-btn-sm" onClick={() => setGhost(null)}>
                    End preview
                  </button>
                </div>
              )}
              {seed && (seed.state === 'running' || seed.state === 'error') && (
                <div className="sm-seed-float">
                  <SeedProgress status={seed} onRetry={retrySeed} onDismiss={() => setSeed(null)} />
                </div>
              )}
              <Toasts toasts={toasts} onDismiss={dismiss} />
              <Legend evidence={!!evidence} atlassian={analysis.goals.some((g) => g.source === 'atlassian')} />
            </StarCanvas>
            <aside className="sm-rail" aria-label="Questions">
              <QuestionsTray questions={questions} busy={busyQ} onAnswer={answer} paused={!!viewingDate} />
            </aside>
            {selectedGoal && (
              <GoalPanel
                goal={selectedGoal}
                state={goalStates.get(selectedGoal.id) || selectedGoal.state}
                items={selectedItems}
                srcByKey={srcByKey}
                onClose={() => setSelected(null)}
                onOpenIssue={openJira}
                whatIf={ghost}
                whatIfLoading={whatIfLoading}
                onWhatIf={() => runWhatIf(selectedGoal.id)}
                onExitWhatIf={() => setGhost(null)}
                rescue={rescue && rescue.goalId === selectedGoal.id ? rescue : null}
                rescueLoading={rescueLoading}
                onRescue={() => runRescue(selectedGoal.id)}
                onCreated={(key, s) => onEpicCreated(selectedGoal, key, s)}
                onError={showError}
              />
            )}
          </main>
          <TimeLapse history={history} index={timeIdx} onChange={setTimeIdx} reduced={reduced} liveScore={displayScore} />
        </>
      )}

      {isEmpty && <Toasts toasts={toasts} onDismiss={dismiss} />}

      {goalForm && (
        <div className="sm-modal-back" onClick={() => setGoalForm(false)}>
          <div className="sm-modal" role="dialog" aria-modal="true" aria-labelledby="gf-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="gf-title">New goal</h2>
            <GoalForm
              onSaved={(g) => {
                setGoalForm(false);
                toast({ text: `Goal "${g.name}" created. Starmap is matching work to it.`, icon: 'check', tone: 'success' });
                load({ silent: true });
              }}
              onCancel={() => setGoalForm(false)}
              onError={showError}
            />
          </div>
        </div>
      )}
    </div>
  );
}
