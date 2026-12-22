import React, { useState } from 'react';
import Icon from './Icon.jsx';

// Guided "Now try" bar: the four-step path through the core moment. Each step ticks
// itself off when it happens (App passes `done` flags) and the next one is highlighted
// with a button that does it. Dismissible.

export const SAMPLE_SUMMARY = 'Page on-call when platform uptime drops below 99.95%';

function CopySample() {
  const [copied, setCopied] = useState(false);
  async function copy(e) {
    // Clipboard can be blocked inside the Jira iframe: fall back to selecting the text.
    try {
      await navigator.clipboard.writeText(SAMPLE_SUMMARY);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const el = e.currentTarget.parentElement?.querySelector('.sm-try-sample-text');
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  }
  return (
    <span className="sm-try-sample">
      <span className="sm-try-sample-text">{SAMPLE_SUMMARY}</span>
      <button className="sm-btn sm-btn-sm sm-try-copy" onClick={copy} aria-label="Copy the sample summary">
        <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? 'Copied' : 'Copy'}
      </button>
    </span>
  );
}

/**
 * steps: [{ id, label, done, action?: { label, fn, disabled? }, extra? }]
 */
export default function NowTry({ steps, onDismiss, projectKey }) {
  const current = steps.findIndex((s) => !s.done);
  const allDone = current === -1;
  return (
    // On the last step (and when all are done) finished steps shrink to their tick, to stay on one row.
    <nav className={`sm-try${allDone || steps[current]?.id === 'live' ? ' sm-try-compact' : ''}`} aria-label="Now try">
      <span className="sm-try-title">{allDone ? 'All done' : 'Now try'}</span>
      <ol className="sm-try-steps">
        {steps.map((s, i) => {
          const isCurrent = i === current;
          return (
            <li
              key={s.id}
              className={`sm-try-step${s.done ? ' sm-try-done' : ''}${isCurrent ? ' sm-try-current' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              title={s.done ? `Done: ${s.label}` : undefined}
            >
              <span className="sm-try-num" aria-hidden="true">
                {s.done ? <Icon name="check" size={16} /> : i + 1}
              </span>
              <span className="sm-try-label">
                {s.label}
                <span className="sm-sr">{s.done ? ' (done)' : isCurrent ? ' (next)' : ''}</span>
              </span>
              {isCurrent && s.action && (
                <button className="sm-btn sm-btn-primary sm-btn-sm" onClick={s.action.fn} disabled={s.action.disabled}>
                  {s.action.label}
                </button>
              )}
              {isCurrent && s.id === 'live' && (
                <>
                  <CopySample />
                  <span className="sm-try-hint">in {projectKey ? `${projectKey}, ` : 'Jira, '}then come back</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {allDone && <span className="sm-try-hint">You saw heal, rescue and a live link. Open Activity to see each API call.</span>}
      <button className="sm-icon-btn sm-try-close" onClick={onDismiss} aria-label="Dismiss the Now try steps">
        <Icon name="close" size={14} />
      </button>
    </nav>
  );
}
