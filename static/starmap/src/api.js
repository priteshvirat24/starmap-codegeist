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
    throw new ApiError(e?.message || `Could not reach Starmap (${name}).`);
  }
  if (res && typeof res === 'object' && res.error) throw new ApiError(res.error.message || 'Something went wrong.');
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
