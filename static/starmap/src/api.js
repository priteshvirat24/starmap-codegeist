// Thin wrapper over @forge/bridge with a mock fallback for local development.
//
// Mock mode is decided ONLY by where the page is served from: a local dev server
// (localhost / 127.0.0.1) or an explicit `?mock` in the URL. Inside Forge we never
// fall back to the mock; if the bridge fails, calls throw and the UI shows an error.
//
// Inside Forge the bridge import is started immediately at module load (main.jsx
// imports this file before rendering). Forge keeps the iframe hidden until the
// bridge has loaded and checked in, so this must not wait for the first resolver call.

export class ApiError extends Error {}

const loc = typeof window !== 'undefined' ? window.location : null;
export const isMock = !!loc && (['localhost', '127.0.0.1', '[::1]'].includes(loc.hostname) || /[?&]mock\b/.test(loc.search));
const inForge = !isMock;

// Kick off the bridge import right away (not lazily) when running inside Forge.
const bridgePromise = inForge ? import('@forge/bridge') : null;
const bridge = () => bridgePromise;
let mockPromise = null;
const mock = () => (mockPromise ||= import('./mock.js'));

// ---------- evidence log bus ----------
// Resolvers return a small `trace` array ({ event, api, id, state, at }) next to their
// usual fields. Every call() hands it to whoever listens (the Activity panel), and a
// call that fails logs itself, so the log also shows what did NOT work.
const traceListeners = new Set();
export function onTrace(fn) {
  traceListeners.add(fn);
  return () => traceListeners.delete(fn);
}
export function emitTrace(entries) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter((e) => e && e.event);
  if (list.length) for (const fn of traceListeners) fn(list);
}

// The Atlassian API each resolver drives, for failure entries the backend could not send.
const FAIL_API = {
  getStarmap: 'Jira REST · POST /rest/api/3/search/jql',
  heal: 'Jira REST · PUT /rest/api/3/issue/{key}/properties/starmap',
  undoHeal: 'Jira REST · PUT /rest/api/3/issue/{key}/properties/starmap',
  answerQuestion: 'Jira REST · PUT /rest/api/3/issue/{key}/properties/starmap',
  linkItem: 'Jira REST · PUT /rest/api/3/issue/{key}/properties/starmap',
  unlinkItem: 'Jira REST · PUT /rest/api/3/issue/{key}/properties/starmap',
  createSuggestedEpic: 'Jira REST · POST /rest/api/3/issue',
  seedDemo: 'Forge Events · Queue seed-queue',
};
const FAIL_EVENT = {
  getStarmap: 'Could not load the map',
  heal: 'Heal failed',
  undoHeal: 'Undo failed',
  answerQuestion: 'Could not save the answer',
  linkItem: 'Could not link',
  unlinkItem: 'Could not unlink',
  createSuggestedEpic: 'Could not create the epic',
  seedDemo: 'Could not start the demo data job',
};
function traceFailure(name, payload, message) {
  if (!FAIL_API[name]) return;
  const id = payload?.key || payload?.projectKey || payload?.batchId || payload?.goalId || null;
  emitTrace({ event: `${FAIL_EVENT[name]}: ${message}`, api: FAIL_API[name], id, state: 'failed', at: new Date().toISOString() });
}

export async function call(name, payload = {}) {
  let res;
  try {
    if (inForge) {
      const { invoke } = await bridge();
      res = await invoke(name, payload);
    } else {
      const { mockInvoke } = await mock();
      res = await mockInvoke(name, payload);
    }
  } catch (e) {
    const msg = e?.message || `Could not reach Starmap (${name}).`;
    traceFailure(name, payload, msg);
    throw new ApiError(msg);
  }
  if (res && typeof res === 'object' && res.error) {
    traceFailure(name, payload, res.error.message || 'Something went wrong.');
    throw new ApiError(res.error.message || 'Something went wrong.');
  }
  if (res && typeof res === 'object' && Array.isArray(res.trace)) emitTrace(res.trace);
  return res;
}

export async function enableTheme() {
  if (!inForge) {
    // Local mock: follow the OS colour scheme the way Jira's theme would, by setting the
    // same data-color-mode attribute that view.theme.enable() sets inside Jira.
    const q = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.setAttribute('data-color-mode', q?.matches ? 'dark' : 'light');
    apply();
    q?.addEventListener?.('change', apply);
    return;
  }
  try {
    const { view } = await bridge();
    await view.theme.enable();
  } catch {
    /* theming is cosmetic */
  }
}

// Subscribe to the global realtime channel the backend publishes on.
// Returns an unsubscribe function. Payload may arrive as a JSON string.
export async function subscribe(channel, onEvent) {
  const handle = (payload, error) => {
    if (error || payload == null) return;
    let p = payload;
    if (typeof p === 'string') {
      try {
        p = JSON.parse(p);
      } catch {
        return;
      }
    }
    onEvent(p);
  };
  try {
    if (inForge) {
      const { realtime } = await bridge();
      const sub = await realtime.subscribeGlobal(channel, handle);
      return () => sub?.unsubscribe?.();
    }
    const { mockSubscribe } = await mock();
    const sub = mockSubscribe(channel, handle);
    return () => sub.unsubscribe();
  } catch {
    return () => {};
  }
}

export async function openIssue(issueKey) {
  if (!inForge) return false;
  try {
    const { router } = await bridge();
    await router.open({ target: 'issue', issueKey });
    return true;
  } catch {
    return false;
  }
}
