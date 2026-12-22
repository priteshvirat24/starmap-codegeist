import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { call } from './api.js';
import { DemoSeedPanel } from './EmptyState.jsx';

// What the star map covers: which Jira projects, and which Atlassian Goals (read from
// Teamwork Graph) join the sky. Also the way in to the demo universe once real goals exist.

export const GOAL_MODES = [
  { value: 'all', label: 'All I can see', short: 'All Atlassian goals' },
  { value: 'linked', label: 'Only with work in scope', short: 'Atlassian goals with work' },
  { value: 'none', label: 'Hide', short: 'Atlassian goals hidden' },
];

export function scopeSummary(config, projectNames) {
  const keys = config?.projectKeys;
  let proj = 'All projects';
  if (Array.isArray(keys) && keys.length) {
    const names = keys.map((k) => projectNames?.get(k) || k);
    proj = names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
  }
  const mode = GOAL_MODES.find((m) => m.value === (config?.atlassianGoals || 'all')) || GOAL_MODES[0];
  return `${proj} \u00B7 ${mode.short}`;
}

export default function ScopePopover({ config, projects, onProjects, onClose, onSaved, onSeedStarted, onReload, onError }) {
  const [keys, setKeys] = useState(() => (Array.isArray(config?.projectKeys) ? [...config.projectKeys] : null));
  const [mode, setMode] = useState(config?.atlassianGoals || 'all');
  const [filter, setFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [demo, setDemo] = useState(false);
  const [loadErr, setLoadErr] = useState(null);
  const ref = useRef(null);
  const [maxH, setMaxH] = useState(null);

  // Never overflow the iframe: cap the height to the space below the Scope button
  // (the content scrolls inside), and re-check when the window resizes.
  useLayoutEffect(() => {
    const fit = () => {
      if (!ref.current) return;
      const top = ref.current.getBoundingClientRect().top;
      setMaxH(Math.max(200, window.innerHeight - top - 12));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Fresh config + project list each time the popover opens.
  useEffect(() => {
    let alive = true;
    call('getConfig')
      .then((c) => {
        if (!alive || !c) return;
        setKeys(Array.isArray(c.projectKeys) && c.projectKeys.length ? [...c.projectKeys] : null);
        setMode(c.atlassianGoals || 'all');
      })
      .catch(() => {});
    if (!projects)
      call('listProjects')
        .then((list) => alive && onProjects(list || []))
        .catch((e) => alive && setLoadErr(e.message));
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    ref.current?.querySelector('input, button')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('.sm-scope-btn')) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = projects || [];
    return q ? list.filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(q)) : list;
  }, [projects, filter]);

  const all = !keys || !keys.length;
  const toggle = (k) =>
    setKeys((cur) => {
      const set = new Set(cur || []);
      if (set.has(k)) set.delete(k);
      else set.add(k);
      return set.size ? [...set] : null;
    });

  const dirty =
    JSON.stringify((keys || []).slice().sort()) !== JSON.stringify((config?.projectKeys || []).slice().sort()) ||
    mode !== (config?.atlassianGoals || 'all');

  async function save() {
    setSaving(true);
    try {
      const res = await call('saveConfig', { projectKeys: all ? null : keys, atlassianGoals: mode });
      onSaved(res?.config || { projectKeys: all ? null : keys, atlassianGoals: mode });
    } catch (e) {
      onError(e, save);
      setSaving(false);
    }
  }

  return (
    <div className="sm-scope-pop" ref={ref} style={maxH ? { maxHeight: maxH } : undefined} role="dialog" aria-label="Star map scope" onClick={(e) => e.stopPropagation()}>
      {demo ? (
        <div className="sm-scope-sec">
          <h2 className="sm-scope-title">Load demo universe</h2>
          <DemoSeedPanel
            intro="Creates sample goals, epics, issues and customer requests in a project you choose. When it finishes, the map is scoped to that project. Your real goals are untouched; switch back here any time."
            onSeedStarted={(st) => {
              onSeedStarted(st);
              onClose();
            }}
            onReload={() => {
              onReload();
              onClose();
            }}
            onError={onError}
            onBack={() => setDemo(false)}
          />
        </div>
      ) : (
        <>
          <div className="sm-scope-sec">
            <h2 className="sm-scope-title">Projects</h2>
            {projects && projects.length > 7 && (
              <input className="sm-input sm-scope-filter" placeholder="Filter projects" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter projects" />
            )}
            <ul className="sm-scope-list">
              <li>
                <label className="sm-check">
                  <input type="checkbox" checked={all} onChange={() => setKeys(null)} />
                  <span>
                    All projects <span className="sm-scope-hint">newest 300 work items you can see</span>
                  </span>
                </label>
              </li>
              {!projects && !loadErr && <li className="sm-scope-hint">Loading projects{'\u2026'}</li>}
              {loadErr && <li className="sm-error-text">{loadErr}</li>}
              {shown.map((p) => (
                <li key={p.key}>
                  <label className="sm-check">
                    <input type="checkbox" checked={!all && keys.includes(p.key)} onChange={() => toggle(p.key)} />
                    <span>
                      {p.name} <span className="sm-key">{p.key}</span>
                      {p.type === 'service_desk' && <span className="sm-scope-hint"> service</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="sm-scope-sec">
            <h2 className="sm-scope-title" id="sm-goalmode-label">Atlassian goals</h2>
            <div className="sm-seg" role="radiogroup" aria-labelledby="sm-goalmode-label">
              {GOAL_MODES.map((m) => (
                <button key={m.value} role="radio" aria-checked={mode === m.value} className={`sm-seg-btn${mode === m.value ? ' sm-seg-on' : ''}`} onClick={() => setMode(m.value)}>
                  {m.label}
                </button>
              ))}
            </div>
            <p className="sm-scope-hint sm-scope-note">Read from Teamwork Graph. Starmap never changes Atlassian goals.</p>
          </div>
          <div className="sm-form-actions sm-scope-actions">
            <button className="sm-btn sm-btn-subtle" onClick={onClose}>
              Cancel
            </button>
            <button className="sm-btn sm-btn-primary" onClick={save} disabled={saving || !dirty}>
              {saving ? 'Applying\u2026' : 'Apply'}
            </button>
          </div>
          <div className="sm-scope-sec sm-scope-demo">
            <div>
              <strong>Demo universe</strong>
              <p className="sm-scope-hint">Sample goals and work in a project you pick, to try every feature.</p>
            </div>
            <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={() => setDemo(true)}>
              <Icon name="star" size={14} /> Load demo
            </button>
          </div>
        </>
      )}
    </div>
  );
}
