import Icon, { STATE_ICON } from './Icon.jsx';
import React from 'react';

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div className="sm-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`sm-toast sm-toast-${t.tone || 'info'}`}>
          {t.icon && <Icon name={t.icon} className="sm-toast-icon" />}
          <span className="sm-toast-text">{t.text}</span>
          {t.action && (
            <button
              className="sm-toast-action"
              onClick={() => {
                onDismiss(t.id);
                t.action.fn();
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="sm-toast-close" onClick={() => onDismiss(t.id)} aria-label="Dismiss">
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
