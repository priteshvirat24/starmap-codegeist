import React, { useEffect, useState } from 'react';
import { call } from './api.js';
import Icon from './Icon.jsx';

// A small picture of what the map will show: a goal card with work linked to it,
// and one item that is not linked yet.
function Hero() {
  const dots = [
    [70, 40, 'e'], [62, 112, 'i'], [104, 128, 'i'], [262, 34, 'i'], [296, 70, 'e'], [282, 124, 'i'], [214, 136, 'i'],
  ];
  return (
    <svg className="sm-hero-art sm-acc-blue" viewBox="0 0 360 170" aria-hidden="true">
      <rect x="40" y="8" width="280" height="150" rx="22" className="sm-hero-zone" />
      {dots.map(([x, y], i) => (
        <line key={`l${i}`} x1={x} y1={y} x2={180} y2={82} className="sm-hero-line" />
      ))}
      <rect x="110" y="52" width="140" height="60" rx="8" className="sm-hero-card" />
      <clipPath id="sm-hero-clip">
        <rect x="110" y="52" width="140" height="60" rx="8" />
      </clipPath>
      <rect x="110" y="52" width="140" height="3" clipPath="url(#sm-hero-clip)" className="sm-hero-stripe" />
      <circle cx="234" cy="71" r="7" className="sm-hero-zone" />
      <rect x="124" y="66" width="96" height="10" rx="3" className="sm-hero-text" />
      <rect x="124" y="86" width="52" height="14" rx="3" className="sm-hero-loz" />
      {dots.map(([x, y, k], i) => (
        <circle key={`d${i}`} cx={x} cy={y} r={k === 'e' ? 5 : 3.5} className={k === 'e' ? 'sm-hero-epic' : 'sm-hero-dot'} />
      ))}
      <circle cx="330" cy="150" r="4" className="sm-hero-stray" />
    </svg>
  );
}

export function GoalForm({ onSaved, onCancel, onError }) {
  const [f, setF] = useState({ name: '', description: '', owner: '', targetDate: '' });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) return;
    setSaving(true);
    const goal = {
      id: `g-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: f.name.trim(),
      description: f.description.trim(),
      owner: f.owner.trim(),
      targetDate: f.targetDate || null,
      status: 'On track',
      source: 'starmap',
    };
    try {
      await call('saveGoal', goal);
      onSaved(goal);
    } catch (err) {
      onError(err, () => submit(e));
      setSaving(false);
    }
  }
  return (
    <form className="sm-form" onSubmit={submit}>
      <label className="sm-label" htmlFor="gf-name">Goal name <span aria-hidden="true">*</span></label>
      <input id="gf-name" className="sm-input" value={f.name} onChange={set('name')} placeholder="e.g. Reduce support load" required autoFocus maxLength={120} />
      <label className="sm-label" htmlFor="gf-desc">What does success look like?</label>
      <textarea id="gf-desc" className="sm-input" rows={3} value={f.description} onChange={set('description')} placeholder="Words here help Starmap match work to this goal." maxLength={600} />
      <div className="sm-form-row">
        <div>
          <label className="sm-label" htmlFor="gf-owner">Owner</label>
          <input id="gf-owner" className="sm-input" value={f.owner} onChange={set('owner')} placeholder="Name" maxLength={80} />
        </div>
        <div>
          <label className="sm-label" htmlFor="gf-date">Target date</label>
          <input id="gf-date" type="date" className="sm-input" value={f.targetDate} onChange={set('targetDate')} />
        </div>
      </div>
      <div className="sm-form-actions">
        {onCancel && (
          <button type="button" className="sm-btn sm-btn-subtle" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="sm-btn sm-btn-primary" disabled={saving || !f.name.trim()}>
          {saving ? 'Saving\u2026' : 'Create goal'}
        </button>
      </div>
    </form>
  );
}

export function SeedProgress({ status, onRetry, onDismiss }) {
  if (!status || status.state === 'idle') return null;
  const pct = status.total ? Math.round((status.done / status.total) * 100) : 0;
  if (status.state === 'error') {
    return (
      <div className="sm-seed" role="alert">
        <p className="sm-error-text">
          Loading the demo universe{status.projectKey ? ` into ${status.projectKey}` : ''} failed{status.step ? ` while ${String(status.step).toLowerCase()}` : ''}: {status.error || 'unknown error'}
        </p>
        <div className="sm-form-actions">
          {onDismiss && (
            <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={onDismiss}>
              Dismiss
            </button>
          )}
          {onRetry && status.projectKey && (
            <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="sm-seed" role="status" aria-live="polite">
      <div className="sm-seed-row">
        <span>{status.state === 'done' ? 'Universe ready' : status.step || 'Starting'}{status.state === 'done' ? '' : '\u2026'}</span>
        <span>{status.done}/{status.total}</span>
      </div>
      <div className="sm-progress" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// Pick a project and seed the demo universe into it. Shared by the empty state and
// the Scope popover (so the demo can be loaded even when real goals already exist).
export function DemoSeedPanel({ onSeedStarted, onReload, onError, onBack, backLabel = 'Back', intro }) {
  const [projects, setProjects] = useState(null);
  const [projectKey, setProjectKey] = useState('');
  const [starting, setStarting] = useState(false);
  const [already, setAlready] = useState(null); // seed status when the demo was already loaded

  useEffect(() => {
    let alive = true;
    call('listProjects')
      .then((list) => {
        if (!alive) return;
        const sorted = [...(list || [])].sort((a, b) => (a.type === 'software' ? 0 : 1) - (b.type === 'software' ? 0 : 1));
        setProjects(sorted);
        setProjectKey(sorted[0]?.key || '');
      })
      .catch((e) => {
        if (!alive) return;
        onError(e);
        onBack?.();
      });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function seed(force = false) {
    setStarting(true);
    try {
      const res = await call('seedDemo', { projectKey, force });
      if (res && res.started === false) {
        // Either a seed is already running (show its progress) or the demo is already loaded.
        if (res.status?.state === 'running') onSeedStarted(res.status);
        else setAlready(res.status || { projectKey });
        return;
      }
      setAlready(null);
      onSeedStarted({ state: 'running', step: 'Starting', done: 0, total: 0, projectKey });
    } catch (e) {
      onError(e, () => seed(force));
    } finally {
      setStarting(false);
    }
  }

  return (
    <>
      <p className="sm-muted">
        {intro || 'Creates sample goals, epics, issues and customer requests in a project you choose, so you can try every feature. Nothing outside that project changes.'}
      </p>
      <label className="sm-label" htmlFor="seed-proj">Project</label>
      <select id="seed-proj" className="sm-select" value={projectKey} onChange={(e) => setProjectKey(e.target.value)} disabled={!projects}>
        {!projects && <option>Loading projects{'\u2026'}</option>}
        {projects?.map((p) => (
          <option key={p.key} value={p.key}>
            {p.name} ({p.key})
          </option>
        ))}
      </select>
      {projects && !projects.length && <p className="sm-error-text">No projects you can create issues in. Create a Jira project first.</p>}
      {already && (
        <div className="sm-seed" role="status">
          <p className="sm-muted">
            Demo already loaded{already.projectKey ? ` in ${already.projectKey}` : ''}. Reload to see it, or load it again to recreate the sample work.
          </p>
          <div className="sm-form-actions">
            {onReload && (
              <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={onReload}>
                Reload
              </button>
            )}
            <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={() => seed(true)} disabled={starting}>
              Load again
            </button>
          </div>
        </div>
      )}
      <div className="sm-form-actions">
        {onBack && (
          <button className="sm-btn sm-btn-subtle" onClick={onBack}>
            {backLabel}
          </button>
        )}
        <button className="sm-btn sm-btn-primary" onClick={() => seed(false)} disabled={!projectKey || starting}>
          {starting ? 'Starting\u2026' : 'Load demo data'}
        </button>
      </div>
    </>
  );
}

// The demo's real size (src/data/demoUniverse.js), said plainly before anything is created.
const DEMO_SIZE = '4 sample goals and 101 sample Jira issues (9 epics, 52 stories, 40 customer requests)';

/** Software projects first; the demo needs a project with Story/Task issue types. */
function sortProjects(list) {
  return [...(list || [])].sort((a, b) => (a.type === 'software' ? 0 : 1) - (b.type === 'software' ? 0 : 1));
}

/**
 * First run: one primary button that loads the demo into a project, with one line that
 * says exactly what it creates and where. With exactly one software project it is
 * preselected and named; with several, a small inline picker chooses.
 */
function QuickDemo({ onSeedStarted, onReload, onError }) {
  const [projects, setProjects] = useState(null);
  const [projectKey, setProjectKey] = useState('');
  const [starting, setStarting] = useState(false);
  const [already, setAlready] = useState(null);

  useEffect(() => {
    let alive = true;
    call('listProjects')
      .then((list) => {
        if (!alive) return;
        const sorted = sortProjects(list);
        setProjects(sorted);
        setProjectKey(sorted[0]?.key || '');
      })
      .catch((e) => {
        if (!alive) return;
        setProjects([]);
        onError(e);
      });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function seed(force = false) {
    setStarting(true);
    try {
      const res = await call('seedDemo', { projectKey, force });
      if (res && res.started === false) {
        if (res.status?.state === 'running') onSeedStarted(res.status);
        else setAlready(res.status || { projectKey });
        return;
      }
      onSeedStarted({ state: 'running', step: 'Starting', done: 0, total: 0, projectKey });
    } catch (e) {
      onError(e, () => seed(force));
    } finally {
      setStarting(false);
    }
  }

  const software = (projects || []).filter((p) => p.type === 'software');
  const chosen = (projects || []).find((p) => p.key === projectKey);
  // A picker only when there is a real choice: one software project is simply used.
  const needsPicker = !!projects && (software.length > 1 || (!software.length && projects.length > 1));

  return (
    <div className="sm-quick">
      <button className="sm-btn sm-btn-primary sm-btn-hero" onClick={() => seed(false)} disabled={!projectKey || starting}>
        <Icon name="star" size={16} /> {starting ? 'Starting\u2026' : 'Load demo data (1 click)'}
      </button>
      {!projects && <p className="sm-quick-line">Finding a project to put the sample issues in{'\u2026'}</p>}
      {projects && !projects.length && (
        <p className="sm-quick-line sm-error-text">Starmap needs a Jira project to put the sample issues in. Create a project, then reload this page.</p>
      )}
      {projects && projects.length > 0 && (
        <p className="sm-quick-line">
          Creates {DEMO_SIZE} in{' '}
          {needsPicker ? (
            <select className="sm-select sm-quick-select" value={projectKey} onChange={(e) => setProjectKey(e.target.value)} aria-label="Project for the sample issues">
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          ) : (
            <strong>
              {chosen?.name} ({chosen?.key})
            </strong>
          )}
          . Nothing outside that project changes.
        </p>
      )}
      {already && (
        <div className="sm-seed" role="status">
          <p className="sm-muted">
            Demo data is already loaded{already.projectKey ? ` in ${already.projectKey}` : ''}. Reload to see it, or load it again to recreate the sample issues.
          </p>
          <div className="sm-form-actions">
            <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={onReload}>
              Reload
            </button>
            <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={() => seed(true)} disabled={starting}>
              Load again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EmptyState({ seedStatus, onSeedStarted, onRetrySeed, onReload, onGoalSaved, onError }) {
  const [mode, setMode] = useState(null); // null | goal
  const running = seedStatus && seedStatus.state === 'running';

  return (
    <div className="sm-empty">
      <div className="sm-empty-card">
        <Hero />
        <h2>Map your work to your goals</h2>
        <p className="sm-empty-lead">
          Starmap links every Jira work item to the goal it serves. Work that serves no goal, stalled goals and goals nobody is working on become obvious at a glance.
        </p>
        {(running || seedStatus?.state === 'done' || seedStatus?.state === 'error') && <SeedProgress status={seedStatus} onRetry={onRetrySeed} />}
        {running && <p className="sm-quick-line">The map opens on its own when the sample data is ready.</p>}
        {!mode && !running && (
          <>
            <QuickDemo onSeedStarted={onSeedStarted} onReload={onReload} onError={onError} />
            <p className="sm-quick-alt">
              Using your own goals instead?{' '}
              <button className="sm-btn sm-btn-link" onClick={() => setMode('goal')}>
                Create a goal
              </button>
            </p>
          </>
        )}
        {mode === 'goal' && (
          <div className="sm-empty-panel">
            <GoalForm onSaved={onGoalSaved} onCancel={() => setMode(null)} onError={onError} />
          </div>
        )}
      </div>
    </div>
  );
}
