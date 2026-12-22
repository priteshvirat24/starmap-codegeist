import React, { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

// Evidence log: every Atlassian API call Starmap made in this session, newest first.
// Entries come from the resolvers' `trace` arrays (see api.js onTrace) and from live
// realtime events. Each one names the event, the API, the real id, the state and the time.

const STATE = {
  ok: { icon: 'check', label: 'OK', cls: 'sm-act-ok' },
  failed: { icon: 'alert', label: 'Failed', cls: 'sm-act-failed' },
  skipped: { icon: 'ring', label: 'Skipped', cls: 'sm-act-skipped' },
};

const time = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

// Long REST paths may wrap only after a "/", never inside an issue key like SHOP-12.
function ApiText({ text }) {
  const parts = String(text || '').split('/');
  return parts.map((seg, i) => (
    <React.Fragment key={i}>
      <span className={i ? 'sm-act-seg' : undefined}>{seg}</span>
      {i < parts.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </React.Fragment>
  ));
}

/** Header toggle: "Activity" with a count of entries the person has not looked at yet. */
export function ActivityButton({ open, unseen, onToggle }) {
  return (
    <button
      className={`sm-btn sm-act-btn${open ? ' sm-act-btn-on' : ''}`}
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="sm-activity"
      title="Every call Starmap made to Jira, Teamwork Graph and Forge"
    >
      <Icon name="activity" size={14} /> Activity
      {unseen > 0 && !open && <span className="sm-count sm-act-count">{unseen > 99 ? '99+' : unseen}</span>}
    </button>
  );
}

export default function ActivityPanel({ entries, onClose, demoMode }) {
  const ref = useRef(null);

  // Esc or a click outside closes the panel (the header button toggles it).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('.sm-act-btn')) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);

  const counts = entries.reduce((m, e) => ({ ...m, [e.state]: (m[e.state] || 0) + 1 }), {});

  return (
    <section id="sm-activity" className="sm-activity" ref={ref} aria-label="Activity" onClick={(e) => e.stopPropagation()}>
      <div className="sm-act-head">
        <div>
          <h2 className="sm-act-title">Activity</h2>
          <p className="sm-act-sub">
            Calls to Jira, Teamwork Graph and Forge in this session, newest first.
            {entries.length > 0 && (
              <>
                {' '}
                {counts.ok || 0} OK{counts.failed ? `, ${counts.failed} failed` : ''}
                {counts.skipped ? `, ${counts.skipped} skipped` : ''}.
              </>
            )}
          </p>
        </div>
        <button className="sm-icon-btn" onClick={onClose} aria-label="Close activity">
          <Icon name="close" size={14} />
        </button>
      </div>
      {demoMode && (
        <p className="sm-act-demo">
          <Icon name="info" size={14} /> Local demo mode: these calls are simulated. Inside Jira they are real.
        </p>
      )}
      {!entries.length ? (
        <p className="sm-act-empty">Nothing yet. Load, heal or link something and each call shows up here.</p>
      ) : (
        <ol className="sm-act-list">
          {entries.map((e) => {
            const st = STATE[e.state] || STATE.ok;
            return (
              <li key={e.uid} className={`sm-act-item ${st.cls}`}>
                <Icon name={st.icon} size={16} className="sm-act-icon" />
                <div className="sm-act-body">
                  <p className="sm-act-event">{e.event}</p>
                  <p className="sm-act-api">
                    <ApiText text={e.api} />
                  </p>
                  <div className="sm-act-meta">
                    {e.id && <span className="sm-act-id">{e.id}</span>}
                    <span className={`sm-lozenge sm-act-state`}>{st.label}</span>
                    <time className="sm-act-time" dateTime={e.at}>{time(e.at)}</time>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
