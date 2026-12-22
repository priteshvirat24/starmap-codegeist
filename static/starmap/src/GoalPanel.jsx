import Icon, { STATE_ICON } from './Icon.jsx';
import React, { useEffect, useMemo, useRef } from 'react';
import RescueCards, { initials } from './RescueCards.jsx';
import { STATE_LABEL } from './model.js';


export function StateLozenge({ state }) {
  return (
    <span className={`sm-lozenge sm-loz-${state}`}>
      <Icon name={STATE_ICON[state]} size={12} /> {STATE_LABEL[state]}
    </span>
  );
}

function fmtDate(d) {
  if (!d) return null;
  try {
    return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return d;
  }
}

export default function GoalPanel({
  goal,
  state,
  items,
  srcByKey,
  onClose,
  onOpenIssue,
  whatIf,
  whatIfLoading,
  onWhatIf,
  onExitWhatIf,
  rescue,
  rescueLoading,
  onRescue,
  onCreated,
  onError,
}) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, [goal.id]);

  const groups = useMemo(() => {
    const epics = items.filter((i) => i.type === 'epic');
    const byEpic = new Map(epics.map((e) => [e.key, []]));
    const loose = [];
    for (const it of items) {
      if (it.type === 'epic') continue;
      const ek = it.epicKey || srcByKey.get(it.key)?.epicKey;
      if (ek && byEpic.has(ek)) byEpic.get(ek).push(it);
      else loose.push(it);
    }
    return { epics, byEpic, loose };
  }, [items, srcByKey]);

  const active = items.filter((i) => i.active).length;
  const epicsCount = groups.epics.length;
  const issuesCount = items.length - epicsCount;
  const isWhatIf = whatIf && whatIf.goalId === goal.id;

  const Row = ({ it, child }) => {
    const src = srcByKey.get(it.key);
    return (
      <li className={`sm-work-row${child ? ' sm-child' : ''}${it.active ? '' : ' sm-row-done'}`}>
        <button className="sm-keylink" onClick={() => onOpenIssue(it.key)} title={`Open ${it.key} in Jira`}>
          {it.key}
        </button>
        <span className="sm-work-sum">{it.summary}</span>
        <span className="sm-work-status">{src?.status || (it.active ? 'Active' : 'Done')}</span>
      </li>
    );
  };

  return (
    <aside className="sm-panel" aria-label={`Goal: ${goal.name}`} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
      <div className="sm-panel-head">
        <StateLozenge state={state} />
        <button className="sm-icon-btn" onClick={onClose} aria-label="Close goal panel">
          <Icon name="close" size={14} />
        </button>
      </div>
      <h2 className="sm-panel-title">{goal.name}</h2>
      {goal.description && <p className="sm-panel-desc">{goal.description}</p>}
      <dl className="sm-facts">
        {goal.owner && (
          <div>
            <dt>Owner</dt>
            <dd>
              <span className="sm-avatar" aria-hidden="true">{initials(goal.owner)}</span>
              {goal.owner}
            </dd>
          </div>
        )}
        {goal.targetDate && (
          <div>
            <dt>Target</dt>
            <dd>{fmtDate(goal.targetDate)}</dd>
          </div>
        )}
        {goal.status && (
          <div>
            <dt>Status</dt>
            <dd>{goal.status}</dd>
          </div>
        )}
      </dl>
      <div className="sm-counts">
        <div>
          <b>{active}</b>
          <span>active</span>
        </div>
        <div>
          <b>{epicsCount}</b>
          <span>{epicsCount === 1 ? 'epic' : 'epics'}</span>
        </div>
        <div>
          <b>{issuesCount}</b>
          <span>{issuesCount === 1 ? 'issue' : 'issues'}</span>
        </div>
      </div>

      {state === 'dark' && (
        <div className="sm-rescue-box">
          <p className="sm-rescue-lead">
            <strong>No active work serves this goal.</strong> Starmap can look at customer requests and past epics to suggest what to build.
          </p>
          {!rescue && !rescueLoading && (
            <button className="sm-btn sm-btn-primary sm-btn-block" onClick={onRescue}>
              <Icon name="star" /> Rescue this goal
            </button>
          )}
          <RescueCards goal={goal} rescue={rescue} loading={rescueLoading} onCreated={onCreated} onError={onError} preferredKeys={items.map((it) => String(it.key).split('-')[0])} />
        </div>
      )}

      <div className="sm-whatif">
        {isWhatIf ? (
          <div className="sm-whatif-result" role="status">
            <p>
              If this goal is dropped, <strong>{whatIf.orphanedItems.length}</strong> active item{whatIf.orphanedItems.length === 1 ? '' : 's'} lose their reason
              {whatIf.orphanedPeople?.length ? (
                <>
                  , affecting <strong>{whatIf.orphanedPeople.length}</strong> {whatIf.orphanedPeople.length === 1 ? 'person' : 'people'}
                </>
              ) : null}
              {whatIf.unansweredRequests?.length ? (
                <>
                  , and <strong>{whatIf.unansweredRequests.length}</strong> customer requests go unanswered
                </>
              ) : null}
              .
            </p>
            {whatIf.orphanedPeople?.length > 0 && <p className="sm-muted">{whatIf.orphanedPeople.join(', ')}</p>}
            <button className="sm-btn sm-btn-subtle sm-btn-sm" onClick={onExitWhatIf}>
              End preview
            </button>
          </div>
        ) : (
          <button className="sm-btn sm-btn-subtle sm-btn-block" onClick={onWhatIf} disabled={whatIfLoading}>
            {whatIfLoading ? 'Calculating\u2026' : 'Preview dropping this goal'}
          </button>
        )}
      </div>

      <section aria-label="Linked work">
        <h3 className="sm-section-title">Linked work</h3>
        {!items.length && <p className="sm-muted">Nothing is linked yet.</p>}
        <ul className="sm-work">
          {groups.epics.map((e) => (
            <React.Fragment key={e.key}>
              <Row it={e} />
              {groups.byEpic.get(e.key).slice(0, 8).map((c) => (
                <Row key={c.key} it={c} child />
              ))}
              {groups.byEpic.get(e.key).length > 8 && <li className="sm-more">+{groups.byEpic.get(e.key).length - 8} more</li>}
            </React.Fragment>
          ))}
          {groups.loose.map((c) => (
            <Row key={c.key} it={c} />
          ))}
        </ul>
      </section>
    </aside>
  );
}
