import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  mapGoalStatus,
  isGoalActive,
  mapGoal,
  toDate,
  readCypherRows,
  linksFromGoalWorkRows,
  mergeLinks,
  classifyErrors,
  goalUpdatesDoc,
  workItemGoalsDoc,
  workItemAri,
  loadAtlassianGoals,
} from '../src/data/twg.js';
import { analyze } from '../src/engine/align.js';

const GOAL_A = 'ari:cloud:townsquare:0f7c1e2a-1111-4c9a-9f0b-3d5e7a1c2b44:goal/aaa';
const GOAL_B = 'ari:cloud:townsquare:0f7c1e2a-1111-4c9a-9f0b-3d5e7a1c2b44:goal/bbb';

const goalNode = (id, extra = {}) => ({
  __typename: 'AtlassianGoal',
  id,
  key: 'GOAL-1',
  name: 'Cut checkout drop-off by 20%',
  description: 'Fewer customers abandon the cart.',
  url: 'https://home.atlassian.com/o/x/goal/GOAL-1',
  archived: false,
  dueDateStartedAt: '2027-03-01T00:00:00Z',
  dueDateEndedAt: '2027-03-31T00:00:00Z',
  owner: { __typename: 'AtlassianUser', name: 'Priya Shah', accountId: '712020:abc' },
  ...extra,
});

// Realistic customQuery payload for starmap_goalWork (shape per TWG docs).
const goalWorkPayload = {
  data: {
    customQuery: {
      edges: [
        {
          node: {
            columns: [
              { key: 'goal', value: { __typename: 'CypherQueryResultNode', id: GOAL_A, data: { __typename: 'AtlassianGoal', id: GOAL_A, name: 'A' } } },
              {
                key: 'items',
                value: {
                  __typename: 'CypherQueryResultListNode',
                  nodes: [
                    { id: 'ari:cloud:jira:c:issue/10001', data: { __typename: 'JiraWorkItem', id: 'ari:cloud:jira:c:issue/10001', key: 'SHOP-1' } },
                    { id: 'ari:cloud:jira:c:issue/10002', data: { __typename: 'JiraWorkItem', id: 'ari:cloud:jira:c:issue/10002', key: 'SHOP-2' } },
                  ],
                },
              },
            ],
          },
        },
        {
          node: {
            columns: [
              { key: 'goal', value: { __typename: 'CypherQueryResultNode', id: GOAL_B, data: { __typename: 'AtlassianGoal', id: GOAL_B } } },
              { key: 'items', value: { __typename: 'CypherQueryResultListNode', nodes: [{ id: 'x', data: { __typename: 'JiraWorkItem', id: 'x', key: 'SHOP-2' } }] } },
            ],
          },
        },
      ],
      pageInfo: { hasNextPage: false, endCursor: null },
    },
  },
};

describe('twg status mapping', () => {
  test('maps GoalState values to engine words', () => {
    assert.equal(mapGoalStatus('ON_TRACK'), 'on track');
    assert.equal(mapGoalStatus('AT_RISK'), 'at risk');
    assert.equal(mapGoalStatus('OFF_TRACK'), 'off track');
    assert.equal(mapGoalStatus('DONE'), 'done');
    assert.equal(mapGoalStatus('CANCELLED'), 'cancelled');
    assert.equal(mapGoalStatus('PAUSED'), 'paused');
    assert.equal(mapGoalStatus('PENDING'), 'pending');
    assert.equal(mapGoalStatus('ARCHIVED'), 'archived');
  });

  test('accepts Cypher enum forms, friendly text and empties', () => {
    assert.equal(mapGoalStatus('NEW_STATUS_AT_RISK'), 'at risk');
    assert.equal(mapGoalStatus('OLD_STATUS_OFF_TRACK'), 'off track');
    assert.equal(mapGoalStatus('NEW_STATUS_NOT_SET'), 'pending');
    assert.equal(mapGoalStatus('On track'), 'on track');
    assert.equal(mapGoalStatus('off-track'), 'off track');
    assert.equal(mapGoalStatus('completed'), 'done');
    assert.equal(mapGoalStatus(null), 'pending');
    assert.equal(mapGoalStatus('ON_TRACK', { archived: true }), 'archived');
  });

  test('isGoalActive is false only for done, cancelled, archived', () => {
    for (const s of ['DONE', 'CANCELLED', 'canceled', 'ARCHIVED', 'completed']) assert.equal(isGoalActive(s), false, s);
    for (const s of ['ON_TRACK', 'AT_RISK', 'OFF_TRACK', 'PAUSED', 'PENDING', null]) assert.equal(isGoalActive(s), true, String(s));
  });

  test('engine reads mapped at risk / off track as atRisk', () => {
    const goals = [
      mapGoal(goalNode(GOAL_A), { newState: 'AT_RISK' }),
      mapGoal(goalNode(GOAL_B, { name: 'Expand to Japan' }), { newState: 'OFF_TRACK' }),
    ];
    const issues = [
      { key: 'SHOP-1', summary: 'Checkout fix', goalIds: [GOAL_A], status: 'In Progress', updated: '2026-12-20' },
      { key: 'SHOP-2', summary: 'Japan site', goalIds: [GOAL_B], status: 'In Progress', updated: '2026-12-20' },
    ];
    const a = analyze({ goals, epics: [], issues, requests: [] }, { now: '2026-12-22T00:00:00Z' });
    assert.deepEqual(a.goals.map((g) => g.state), ['atRisk', 'atRisk']);
  });
});

describe('twg goal mapping', () => {
  test('maps a hydrated goal plus its latest update', () => {
    const g = mapGoal(goalNode(GOAL_A), { newState: 'ON_TRACK', newScore: 70, targetDateAt: '2027-04-30T00:00:00Z', createdAt: '2026-12-18T09:00:00Z' });
    assert.deepEqual(g, {
      id: GOAL_A,
      name: 'Cut checkout drop-off by 20%',
      description: 'Fewer customers abandon the cart.',
      status: 'on track',
      owner: 'Priya Shah',
      targetDate: '2027-03-31',
      url: 'https://home.atlassian.com/o/x/goal/GOAL-1',
      source: 'atlassian',
      key: 'GOAL-1',
      score: 70,
      lastUpdate: '2026-12-18',
    });
  });

  test('falls back to update target date and handles missing fields', () => {
    const g = mapGoal({ id: GOAL_B, name: 'Expand to Japan' }, { targetDateAt: '2027-06-30T00:00:00Z' });
    assert.equal(g.targetDate, '2027-06-30');
    assert.equal(g.owner, null);
    assert.equal(g.description, '');
    assert.equal(g.status, 'pending');
  });

  test('archived goals are archived whatever the last update says', () => {
    assert.equal(mapGoal(goalNode(GOAL_A, { archived: true }), { newState: 'ON_TRACK' }).status, 'archived');
  });

  test('rejects non-goals and nameless nodes', () => {
    assert.equal(mapGoal(null), null);
    assert.equal(mapGoal({ id: 'x', name: 'Proj', __typename: 'AtlassianProject' }), null);
    assert.equal(mapGoal({ id: 'x' }), null);
  });

  test('toDate handles ISO, epoch millis and junk', () => {
    assert.equal(toDate('2027-03-31T23:00:00Z'), '2027-03-31');
    assert.equal(toDate(Date.UTC(2027, 0, 15)), '2027-01-15');
    assert.equal(toDate('not a date'), null);
    assert.equal(toDate(''), null);
  });
});

describe('twg cypher rows and links', () => {
  test('readCypherRows flattens single and list columns', () => {
    const rows = readCypherRows(goalWorkPayload);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].goal.id, GOAL_A);
    assert.deepEqual(rows[0].items.map((i) => i.key), ['SHOP-1', 'SHOP-2']);
  });

  test('linksFromGoalWorkRows builds issueKey -> goalIds, many-to-many', () => {
    const links = linksFromGoalWorkRows(readCypherRows(goalWorkPayload));
    assert.deepEqual(links, { 'SHOP-1': [GOAL_A], 'SHOP-2': [GOAL_A, GOAL_B] });
    assert.deepEqual(linksFromGoalWorkRows(readCypherRows(goalWorkPayload), new Set([GOAL_B])), { 'SHOP-2': [GOAL_B] });
  });

  test('readCypherRows tolerates empty / error payloads', () => {
    assert.deepEqual(readCypherRows(null), []);
    assert.deepEqual(readCypherRows({ data: { customQuery: null }, errors: [{}] }), []);
  });

  test('mergeLinks de-duplicates', () => {
    assert.deepEqual(mergeLinks({ A: ['1'] }, { A: ['1', '2'], B: ['3'] }), { A: ['1', '2'], B: ['3'] });
  });

  test('alias documents carry valid operation names and one field per id', () => {
    const d = goalUpdatesDoc(3);
    assert.match(d, /^query starmap_goalUpdates\(\$g0: ID!, \$g1: ID!, \$g2: ID!\)/);
    assert.equal((d.match(/atlassianGoalUpdates\(/g) || []).length, 3);
    assert.match(workItemGoalsDoc(2), /w1: jiraWorkItemGoals\(id: \$w1/);
    assert.equal(workItemAri('c-1', '10001'), 'ari:cloud:jira:c-1:issue/10001');
  });
});

describe('twg error classification', () => {
  test('known execution codes', () => {
    const e = (code, message = '') => [{ message, extensions: { code } }];
    assert.equal(classifyErrors(e('QUERY_NOT_FOUND')).fallback, true);
    assert.equal(classifyErrors(e('FEATURE_UNAVAILABLE')).code, 'FEATURE_UNAVAILABLE');
    assert.equal(classifyErrors(e('STORAGE_UNAVAILABLE')).retry, true);
    assert.equal(classifyErrors([{ message: 'RATE_LIMIT_EXCEEDED for app' }]).retry, true);
    assert.equal(classifyErrors([{ message: 'You must set an operation name of the shape [company]_[operation]', extensions: { classification: 'DataFetchingException' } }]).code, 'OPERATION_NAME');
    assert.equal(classifyErrors([{ message: "Validation error (FieldUndefined@[owner])", extensions: { classification: 'ValidationError' } }]).code, 'SCHEMA');
    assert.equal(classifyErrors([]), null);
  });
});

// Fake TWG client: routes by operation name.
function fakeClient(handlers) {
  const calls = [];
  return {
    calls,
    twg: async (query, variables, op) => {
      calls.push({ op, variables });
      const h = handlers[op];
      if (!h) return { status: 200, json: async () => ({ errors: [{ message: 'no handler', extensions: { code: 'X' } }] }) };
      const body = await h(variables, query);
      return { status: 200, json: async () => body };
    },
    jira: async (what) => (what === 'myself' ? { accountId: '712020:abc' } : { cloudId: 'c-1' }),
  };
}

const updates = (vars) => ({
  data: Object.fromEntries(
    Object.keys(vars).map((k) => [k, { edges: [{ node: { __typename: 'AtlassianGoalUpdate', newState: vars[k] === GOAL_A ? 'AT_RISK' : 'DONE', newScore: 40 } }] }]),
  ),
});

describe('loadAtlassianGoals (fake client)', () => {
  test('persisted tier: all goals plus existing links', async () => {
    const client = fakeClient({
      starmap_goals: () => ({
        data: {
          customQuery: {
            edges: [GOAL_A, GOAL_B].map((id, i) => ({ node: { columns: [{ key: 'goal', value: { id, data: goalNode(id, { name: i ? 'Expand to Japan' : 'Cut checkout drop-off' }) } }] } })),
            pageInfo: { hasNextPage: false },
          },
        },
      }),
      starmap_goalWork: () => goalWorkPayload,
      starmap_goalUpdates: updates,
    });
    const r = await loadAtlassianGoals({ client, queryKeys: { goals: 'k1', goalWork: 'k2' } });
    assert.equal(r.available, true);
    assert.equal(r.mode, 'persisted');
    assert.deepEqual(r.goals.map((g) => [g.name, g.status]), [['Cut checkout drop-off', 'at risk'], ['Expand to Japan', 'done']]);
    assert.deepEqual(r.links, { 'SHOP-1': [GOAL_A], 'SHOP-2': [GOAL_A, GOAL_B] });
    assert.equal(client.calls.find((c) => c.op === 'starmap_goals').variables.queryKey, 'k1');
  });

  test('falls back to curated tier when the persisted query is not registered', async () => {
    const client = fakeClient({
      starmap_goals: () => ({ data: { customQuery: null }, errors: [{ message: 'not found', extensions: { code: 'QUERY_NOT_FOUND' } }] }),
      starmap_userGoals: (vars) => {
        assert.equal(vars.userId, 'ari:cloud:identity::user/712020:abc');
        return { data: { atlassianUserGoalsAndProjects: { edges: [{ node: goalNode(GOAL_A) }, { node: { __typename: 'AtlassianProject', id: 'p' } }], pageInfo: { hasNextPage: false } } } };
      },
      starmap_goalUpdates: updates,
      starmap_workItemGoals: (vars) => ({ data: { w0: { edges: [{ node: { __typename: 'AtlassianGoal', id: GOAL_A } }] }, w1: { edges: [] } } }),
    });
    const r = await loadAtlassianGoals({ client, queryKeys: { goals: 'k1' }, workItems: [{ key: 'SHOP-7', id: '10007' }, { key: 'SHOP-8', id: '10008' }] });
    assert.equal(r.available, true);
    assert.equal(r.mode, 'curated');
    assert.equal(r.goals.length, 1);
    assert.deepEqual(r.links, { 'SHOP-7': [GOAL_A] });
    assert.ok(r.notes.some((n) => /not registered/.test(n)));
    assert.equal(client.calls.find((c) => c.op === 'starmap_workItemGoals').variables.w0, 'ari:cloud:jira:c-1:issue/10007');
  });

  test('never throws: feature off, thrown client, timeout', async () => {
    const off = fakeClient({ starmap_userGoals: () => ({ errors: [{ message: 'nope', extensions: { code: 'FEATURE_UNAVAILABLE' } }] }) });
    const r1 = await loadAtlassianGoals({ client: off });
    assert.equal(r1.available, false);
    assert.match(r1.reason, /not available/);

    const r2 = await loadAtlassianGoals({ client: { twg: async () => { throw new Error('boom'); }, jira: async () => ({ accountId: 'a' }) } });
    assert.equal(r2.available, false);
    assert.match(r2.reason, /Could not reach/);

    const slow = { twg: () => new Promise(() => {}), jira: async () => ({ accountId: 'a' }) };
    const t0 = Date.now();
    const r3 = await loadAtlassianGoals({ client: slow, timeoutMs: 300 });
    assert.equal(r3.available, false);
    assert.match(r3.reason, /too long/);
    assert.ok(Date.now() - t0 < 1500);
  });

  test('empty but available when no goals are visible', async () => {
    const client = fakeClient({ starmap_userGoals: () => ({ data: { atlassianUserGoalsAndProjects: { edges: [], pageInfo: { hasNextPage: false } } } }) });
    const r = await loadAtlassianGoals({ client, accountId: 'a' });
    assert.equal(r.available, true);
    assert.deepEqual(r.goals, []);
    assert.match(r.reason, /scopes/);
  });

  test('schema drift: retries with the minimal goal selection', async () => {
    let n = 0;
    const client = fakeClient({
      starmap_userGoals: (vars, query) => {
        n++;
        if (/owner/.test(query)) return { errors: [{ message: 'Validation error (FieldUndefined@[owner])', extensions: { classification: 'ValidationError' } }] };
        return { data: { atlassianUserGoalsAndProjects: { edges: [{ node: { __typename: 'AtlassianGoal', id: GOAL_A, name: 'Minimal' } }], pageInfo: {} } } };
      },
      starmap_goalUpdates: updates,
    });
    const r = await loadAtlassianGoals({ client, accountId: 'a' });
    assert.equal(n, 2);
    assert.equal(r.goals[0].name, 'Minimal');
  });
});
