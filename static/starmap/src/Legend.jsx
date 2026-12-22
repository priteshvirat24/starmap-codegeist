import React from 'react';
import Icon from './Icon.jsx';

// One-line key across the top of the map. Goal states explain themselves (each card
// carries a labelled lozenge), so the key only covers the marks that have no words.
function Sw({ children }) {
  return (
    <svg width="18" height="12" viewBox="-9 -6 18 12" aria-hidden="true" className="sm-key-sw">
      {children}
    </svg>
  );
}

export default function Legend({ evidence = false, atlassian = false }) {
  return (
    <ul className="sm-legend" aria-label="Map key" onClick={(e) => e.stopPropagation()}>
      <li><Sw><circle r="5" className="sm-k-epic" /><circle r="7.5" className="sm-k-epic-ring" /></Sw>Epic</li>
      <li><Sw><circle r="3.5" className="sm-k-issue" /></Sw>Work item</li>
      <li><Sw><circle r="3.5" className="sm-k-auto" /></Sw>Linked by Starmap</li>
      <li><Sw><circle r="3.5" className="sm-k-stray" /></Sw>Not linked</li>
      {atlassian && <li><Icon name="goal" size={14} className="sm-key-atl" />Atlassian goal</li>}
      {evidence && <li><Sw><circle r="3.5" className="sm-k-request" /></Sw>Customer request</li>}
    </ul>
  );
}
