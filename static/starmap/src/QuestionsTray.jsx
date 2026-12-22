import React, { useMemo, useState } from 'react';

// Questions the engine was not sure enough to answer itself. Shows the 3 most
// confident first; "Skip for now" hides one for this session without answering it.
const SKIP_KEY = 'starmap:skipped';
function readSkipped() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SKIP_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
function writeSkipped(set) {
  try {
    sessionStorage.setItem(SKIP_KEY, JSON.stringify([...set]));
  } catch {
    /* storage is optional */
  }
}

// Lives in the right-hand rail beside the map, so it never covers goals or work.
export default function QuestionsTray({ questions, busy, onAnswer, paused = false }) {
  const [all, setAll] = useState(false);
  const [skipped, setSkipped] = useState(readSkipped);

  const sorted = useMemo(
    () => questions.filter((q) => !skipped.has(q.key)).sort((a, b) => (b.suggestion?.confidence || 0) - (a.suggestion?.confidence || 0)),
    [questions, skipped],
  );
  const skippedCount = questions.length - sorted.length;
  const shown = all ? sorted : sorted.slice(0, 3);

  const skip = (key) =>
    setSkipped((s) => {
      const x = new Set(s).add(key);
      writeSkipped(x);
      return x;
    });
  const unskipAll = () => {
    const x = new Set();
    writeSkipped(x);
    setSkipped(x);
  };

  return (
    <section className="sm-tray" aria-labelledby="sm-tray-title">
      <div className="sm-tray-head">
        <h2 id="sm-tray-title">Questions for you</h2>
        {!paused && sorted.length > 0 && <span className="sm-badge">{sorted.length}</span>}
      </div>
      {paused ? (
        <p className="sm-tray-note">You are looking at a past day. Go back to today to answer questions.</p>
      ) : !questions.length ? (
        <p className="sm-tray-note">No open questions. When Starmap is not sure which goal a work item serves, it asks you here.</p>
      ) : (
        <>
          <p className="sm-tray-note">Starmap was not sure enough to link these on its own.</p>
          <ul className="sm-tray-list">
            {shown.map((q) => {
              const s = q.suggestion;
              const pct = Math.round((s.confidence || 0) * 100);
              const isBusy = busy.has(q.key);
              return (
                <li key={q.key} className="sm-question">
                  <p className="sm-q-text">
                    Link <span className="sm-key">{q.key}</span> to <strong>{s.goalName}</strong>?
                  </p>
                  <p className="sm-q-sum" title={q.summary}>{q.summary}</p>
                  <p className="sm-q-conf">{pct}% match</p>
                  <div className="sm-q-actions">
                    <button className="sm-btn sm-btn-primary sm-btn-sm" disabled={isBusy} onClick={() => onAnswer(q, true)} aria-label={`Yes, link ${q.key} to ${s.goalName}`}>
                      Link
                    </button>
                    <button className="sm-btn sm-btn-sm" disabled={isBusy} onClick={() => onAnswer(q, false)} aria-label={`No, do not link ${q.key}`}>
                      Don't link
                    </button>
                    <button className="sm-btn sm-btn-link sm-btn-sm sm-q-skip" onClick={() => skip(q.key)} disabled={isBusy} aria-label={`Skip ${q.key} for now`}>
                      Skip for now
                    </button>
                  </div>
                </li>
              );
            })}
            {!sorted.length && <li className="sm-tray-note">All caught up for now.</li>}
          </ul>
          {(sorted.length > 3 || skippedCount > 0) && (
            <div className="sm-tray-foot">
              {sorted.length > 3 && (
                <button className="sm-btn sm-btn-link sm-btn-sm" onClick={() => setAll((a) => !a)} aria-expanded={all}>
                  {all ? 'Show top 3' : `Show all ${sorted.length}`}
                </button>
              )}
              {skippedCount > 0 && (
                <button className="sm-btn sm-btn-link sm-btn-sm" onClick={unskipAll}>
                  Bring back {skippedCount} skipped
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
