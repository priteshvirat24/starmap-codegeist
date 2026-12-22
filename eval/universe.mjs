// Evaluation universe: the demo site (4 goals, 9 epics, 52 issues) plus three
// more plausible goals, so a case is a 7-way choice (or "no goal"), not 4-way.
// Written by the team; synthetic.

import { DEMO, DEMO_NOW } from '../src/data/demoUniverse.js';

export const EVAL_NOW = DEMO_NOW;

export const EXTRA_GOALS = [
  {
    id: 'g-search',
    name: 'Lift search conversion 15%',
    description:
      'More shoppers who use site search go on to buy. Better relevance ranking, typo tolerance and synonyms, ' +
      'faceted filters, and fewer zero-result queries in the storefront search.',
    status: 'On track',
    owner: 'Hana Sato',
    targetDate: '2027-06-30',
    source: 'starmap',
  },
  {
    id: 'g-security',
    name: 'Pass SOC 2 Type II audit',
    description:
      'Be ready for the SOC 2 Type II audit in Q3: quarterly access reviews, SSO and MFA for every internal tool, ' +
      'encryption of customer data at rest, audit logging of admin actions and a vendor risk register.',
    status: 'On track',
    owner: 'Aisha Bello',
    targetDate: '2027-09-30',
    source: 'starmap',
  },
  {
    id: 'g-fulfilment',
    name: 'Ship 95% of orders same day',
    description:
      'Orders placed before 2pm leave the warehouse the same day. Faster pick and pack, accurate stock levels, ' +
      'carrier handoff scheduling and fewer orders held for manual review.',
    status: 'On track',
    owner: 'Ben Carter',
    targetDate: '2027-05-31',
    source: 'starmap',
  },
];

export const GOAL_IDS = [...DEMO.goals.map((g) => g.id), ...EXTRA_GOALS.map((g) => g.id)];

// A fresh copy of the base site for one case.
export function baseUniverse() {
  const d = structuredClone({ goals: DEMO.goals, epics: DEMO.epics, issues: DEMO.issues, requests: DEMO.requests });
  d.goals = [...d.goals, ...structuredClone(EXTRA_GOALS)];
  return d;
}

// Put one case into the site the way it would appear in Jira:
// - the item itself is an unlinked, active issue;
// - `epicKey` places it under an existing demo epic;
// - `epic` + `siblings` create a new unlinked epic whose other children may be linked.
export function universeForCase(c) {
  const d = baseUniverse();
  const updated = EVAL_NOW;
  let epicKey = c.epicKey || null;
  if (c.epic) {
    epicKey = 'EVAL-EP';
    d.epics.push({ key: epicKey, summary: c.epic.summary, description: c.epic.description || '', goalIds: [], status: 'In Progress', updated });
    (c.siblings || []).forEach((s, i) => {
      d.issues.push({
        key: `EVAL-S${i + 1}`,
        summary: s.summary,
        description: s.description || '',
        epicKey,
        goalIds: s.goalIds || [],
        status: 'In Progress',
        assignee: 'Eval Sibling',
        updated,
      });
    });
  }
  d.issues.push({
    key: 'EVAL-1',
    summary: c.summary,
    description: c.description || '',
    epicKey,
    goalIds: [],
    status: 'To Do',
    assignee: 'Eval Case',
    updated,
  });
  return d;
}
