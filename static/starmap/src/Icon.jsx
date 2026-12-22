import React from 'react';

// One authored icon set: 16px grid, 1.6 stroke, round caps. Filled shapes only where the
// metaphor is a star (the product's own mark).
const P = {
  star: <path d="M8 1.5c.5 3.3 1.7 4.5 6.5 6.5-4.8 2-6 3.2-6.5 6.5C7.5 11.2 6.3 10 1.5 8 6.3 6 7.5 4.8 8 1.5Z" fill="currentColor" stroke="none" />,
  risk: <><path d="M8 2.2 14.2 13H1.8L8 2.2Z" /><path d="M8 6.5v3" /><circle cx="8" cy="11.3" r="0.4" fill="currentColor" /></>,
  ring: <circle cx="8" cy="8" r="5.5" strokeDasharray="2.4 2.2" />,
  check: <><circle cx="8" cy="8" r="6.2" /><path d="m5.4 8.2 1.8 1.8 3.5-3.7" /></>,
  goal: <><circle cx="8" cy="8" r="6.2" /><circle cx="8" cy="8" r="3.4" /><circle cx="8" cy="8" r="0.8" fill="currentColor" /></>,
  link: <><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-3.7-3.7l-.8.8" /><path d="M9.2 6.8a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 3.7 3.7l.8-.8" /></>,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  play: <path d="M5 3.2v9.6L12.6 8 5 3.2Z" fill="currentColor" />,
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  external: <><path d="M9.5 2.5h4v4" /><path d="m13.5 2.5-6 6" /><path d="M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" /></>,
  undo: <><path d="M5.5 3 2.5 6l3 3" /><path d="M2.5 6H10a3.5 3.5 0 0 1 0 7H6" /></>,
  info: <><circle cx="8" cy="8" r="6" /><path d="M8 7.2V11" /><circle cx="8" cy="5" r="0.4" fill="currentColor" /></>,
  chevronUp: <path d="m4 10 4-4 4 4" />,
  chevronDown: <path d="m4 6 4 4 4-4" />,
  activity: <path d="M1.8 8.5h2.6l1.8-4.6 3.4 8.4 1.8-3.8h2.8" />,
  copy: <><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" /></>,
  alert: <><circle cx="8" cy="8" r="6.2" /><path d="M8 4.8v3.6" /><circle cx="8" cy="11" r="0.4" fill="currentColor" /></>,
};

export const STATE_ICON = { lit: 'check', atRisk: 'risk', dark: 'ring' };

export default function Icon({ name, size = 16, className = '', label }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`sm-icon ${className}`}
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      {P[name]}
    </svg>
  );
}
