import React, { useState } from 'react';
import { call } from './api.js';

let projectsCache = null;

// Default the project picker to where this goal's past work lives (most common key prefix),
// falling back to the first software project. Keeps a rescued epic next to its related work.
function pickDefault(projects, preferredKeys = []) {
  const counts = new Map();
  for (const k of preferredKeys) counts.set(k, (counts.get(k) || 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const hit = ranked.find((k) => projects.some((p) => p.key === k));
  return hit || projects[0]?.key || '';
}

function Card({ s, goal, onCreated, onError, preferredKeys }) {
  const [step, setStep] = useState('idle'); // idle | pick | creating
  const [projects, setProjects] = useState(projectsCache || []);
  const [projectKey, setProjectKey] = useState('');

  async function startCreate() {
    setStep('pick');
    if (!projectsCache) {
      try {
        const list = await call('listProjects');
        const sorted = [...(list || [])].sort((a, b) => (a.type === 'software' ? 0 : 1) - (b.type === 'software' ? 0 : 1));
        projectsCache = sorted;
        setProjects(sorted);
        setProjectKey(pickDefault(sorted, preferredKeys));
      } catch (e) {
        onError(e, startCreate);
        setStep('idle');
      }
    } else {
      setProjectKey(pickDefault(projectsCache, preferredKeys));
    }
  }

  async function create() {
    setStep('creating');
    try {
      const res = await call('createSuggestedEpic', { goalId: goal.id, suggestion: s, projectKey });
      onCreated(res.key, s);
    } catch (e) {
      onError(e, create);
      setStep('pick');
    }
  }

  return (
    <li className="sm-rescue-card">
      <div className="sm-rescue-top">
        <h4>{s.title}</h4>
        <span className="sm-evidence-count" title="Customer requests backing this feature">
          <span className="sm-dot sm-dot-request" aria-hidden="true" /> {s.evidenceCount} request{s.evidenceCount === 1 ? '' : 's'}
        </span>
      </div>
      {s.topOrgs?.length > 0 && (
        <div className="sm-orgs" aria-label="Top customer organisations">
          {s.topOrgs.map((o) => (
            <span key={o.org} className="sm-chip">
              {o.org} <b>{o.count}</b>
            </span>
          ))}
        </div>
      )}
      {s.similarPastEpic && (
        <p className="sm-past">
          <span className="sm-past-label">Worked before</span> {s.similarPastEpic.key} {s.similarPastEpic.summary}
          {s.similarPastEpic.outcome ? <> {'\u2192'} <strong>{s.similarPastEpic.outcome}</strong></> : null}
        </p>
      )}
      {s.reasons?.length > 0 && (
        <ul className="sm-reasons">
          {s.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <div className="sm-rescue-foot">
        {s.suggestedOwner && (
          <span className="sm-owner">
            <span className="sm-avatar" aria-hidden="true">{initials(s.suggestedOwner)}</span>
            Suggested owner: {s.suggestedOwner}
          </span>
        )}
        {step === 'idle' && (
          <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={startCreate}>
            Create epic
          </button>
        )}
      </div>
      {step !== 'idle' && (
        <div className="sm-create-row">
          <label className="sm-label" htmlFor={`proj-${s.title}`}>
            Project
          </label>
          <select id={`proj-${s.title}`} className="sm-select" value={projectKey} onChange={(e) => setProjectKey(e.target.value)} disabled={step === 'creating' || !projects.length}>
            {!projects.length && <option>Loading projects{'\u2026'}</option>}
            {projects.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
          <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={create} disabled={!projectKey || step === 'creating'}>
            {step === 'creating' ? 'Creating\u2026' : 'Create'}
          </button>
          <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={() => setStep('idle')} disabled={step === 'creating'}>
            Cancel
          </button>
        </div>
      )}
    </li>
  );
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export default function RescueCards({ goal, rescue, loading, onCreated, onError, preferredKeys }) {
  if (loading) {
    return (
      <div className="sm-rescue-loading" role="status">
        <span className="sm-spinner" aria-hidden="true" /> Reading customer requests and past epics{'\u2026'}
      </div>
    );
  }
  if (!rescue) return null;
  if (!rescue.suggestions?.length) {
    return <p className="sm-muted">No customer requests or past epics match this goal yet. Try adding a sharper description to the goal.</p>;
  }
  return (
    <section aria-label="Suggested features">
      <h3 className="sm-section-title">Suggested features, backed by evidence</h3>
      <ul className="sm-rescue-list">
        {rescue.suggestions.map((s) => (
          <Card key={s.title} s={s} goal={goal} onCreated={onCreated} onError={onError} preferredKeys={preferredKeys} />
        ))}
      </ul>
    </section>
  );
}
