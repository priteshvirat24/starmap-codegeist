// Atlassian Goals from Teamwork Graph (TWG), read-only.
//
// Starmap can show the goals a company already keeps in Atlassian Home next to
// its own Starmap goals, and pick up the "Contributes to goal" links people
// already made on Jira work items. Two tiers, best first:
//
//   1. Persisted Cypher queries (twg/queries/*.cypher), registered once against
//      this app. They return every goal the user can see and every
//      work-item -> goal link in a few calls. Needs the query keys (UUIDs).
//   2. Curated TWG fields (no registration): goals the user owns, contributes
//      to, follows or viewed, plus links for the work items the caller passes.
//
// Status is not a field on AtlassianGoal; it lives on goal updates, so both
// tiers read the latest update per goal with the curated atlassianGoalUpdates
// field, batched with GraphQL aliases.
//
// Verified against developer.atlassian.com on 2026-12-22:
//   - api.asUser().requestTeamworkGraph(query, variables, operationName) in @forge/api;
//     there is no asApp variant.
//   - Raw cypherQuery is closed to new apps; persisted queries run through
//     customQuery(queryKey, queryParams, first<=25, after).
//   - Operation names must look like company_operation (company >= 3 chars,
//     operation >= 4 chars).
//   - Failures come back as HTTP 200 with errors[]; missing scopes give empty
//     results, not errors.
//
// loadAtlassianGoals never throws: when TWG cannot be used it returns
// { available:false, reason } with a short human-readable reason.

export const SOURCE = 'atlassian';
export const TIME_BUDGET_MS = 8000;
const PAGE_SIZE = 25; // TWG caps `first` at 25
const MAX_PAGES = 12; // 300 rows per persisted query is plenty for a demo-to-midsize site
const ALIAS_BATCH = 10; // curated fields batched per GraphQL request
const MAX_STATUS_LOOKUPS = 60;
const MAX_LINK_LOOKUPS = 60;

/**
 * Query keys returned when the queries were registered (see twg/README.md).
 * Fill these in, or set Forge variables STARMAP_TWG_GOALS_KEY and
 * STARMAP_TWG_GOALWORK_KEY, or pass { queryKeys } to loadAtlassianGoals.
 */
export const QUERY_KEYS = {
  goals: '',
  goalWork: '',
};

// ---------------------------------------------------------------------------
// GraphQL documents (operation names follow the company_operation rule)
// ---------------------------------------------------------------------------

const OWNER_FIELDS = 'owner { __typename ... on AtlassianUser { name accountId } }';
const GOAL_FIELDS_FULL = `id key name description url archived dueDateStartedAt dueDateEndedAt updatedAt parentGoalId ${OWNER_FIELDS}`;
// Used if the full selection is rejected (schema drift during Preview).
const GOAL_FIELDS_MIN = 'id name url';

const customQueryDoc = (op, goalFields) => `
query ${op}($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: ${PAGE_SIZE}, after: $after) {
    edges { node { columns { key value {
      __typename
      ... on CypherQueryResultNode { id data { __typename ... on AtlassianGoal { ${goalFields} } ... on JiraWorkItem { id key } } }
      ... on CypherQueryResultListNode { nodes { id data { __typename ... on AtlassianGoal { id } ... on JiraWorkItem { id key } } } }
    } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

const userGoalsDoc = (goalFields) => `
query starmap_userGoals($userId: ID!, $after: String) {
  atlassianUserGoalsAndProjects(userId: $userId, first: ${PAGE_SIZE}, after: $after) {
    edges { node { __typename ... on AtlassianGoal { ${goalFields} } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

/** One request that reads the latest update of several goals, using aliases g0..gN. */
export function goalUpdatesDoc(count) {
  const vars = Array.from({ length: count }, (_, i) => `$g${i}: ID!`).join(', ');
  const fields = Array.from(
    { length: count },
    (_, i) => `g${i}: atlassianGoalUpdates(goalId: $g${i}, first: 1) { edges { node { __typename ... on AtlassianGoalUpdate { newState newScore targetDateAt createdAt } } } }`,
  ).join('\n  ');
  return `query starmap_goalUpdates(${vars}) {\n  ${fields}\n}`;
}

/** One request that reads the goals linked to several work items, using aliases w0..wN. */
export function workItemGoalsDoc(count) {
  const vars = Array.from({ length: count }, (_, i) => `$w${i}: ID!`).join(', ');
  const fields = Array.from(
    { length: count },
    (_, i) => `w${i}: jiraWorkItemGoals(id: $w${i}, first: ${PAGE_SIZE}) { edges { node { __typename ... on AtlassianGoal { id } } } }`,
  ).join('\n  ');
  return `query starmap_workItemGoals(${vars}) {\n  ${fields}\n}`;
}

// ---------------------------------------------------------------------------
// Pure mapping helpers (exported for tests)
// ---------------------------------------------------------------------------

const STATUS_WORDS = {
  ON_TRACK: 'on track',
  AT_RISK: 'at risk',
  OFF_TRACK: 'off track',
  DONE: 'done',
  COMPLETED: 'done',
  CANCELLED: 'cancelled',
  CANCELED: 'cancelled',
  PAUSED: 'paused',
  PENDING: 'pending',
  ARCHIVED: 'archived',
  NOT_SET: 'pending',
  NULL: 'pending',
};
const INACTIVE = new Set(['done', 'cancelled', 'archived']);

/**
 * Map an Atlassian goal state to the words the engine reads.
 * Accepts GoalState (AT_RISK), Cypher enum forms (NEW_STATUS_AT_RISK), and
 * already-friendly text ("at risk", "On track"). 'at risk' / 'off track'
 * mark a goal atRisk in the engine; done / cancelled / archived are inactive.
 */
export function mapGoalStatus(raw, { archived = false } = {}) {
  if (archived) return 'archived';
  if (raw == null || raw === '') return 'pending';
  const code = String(raw)
    .trim()
    .toUpperCase()
    .replace(/^(NEW|OLD)_STATUS_/, '')
    .replace(/[\s-]+/g, '_');
  return STATUS_WORDS[code] || String(raw).trim().toLowerCase().replace(/_/g, ' ');
}

/** False for goals that are done, cancelled or archived. */
export const isGoalActive = (status) => !INACTIVE.has(mapGoalStatus(status));

/** ISO date (YYYY-MM-DD) or null. */
export function toDate(value) {
  if (value == null || value === '') return null;
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/**
 * Turn a hydrated AtlassianGoal (plus its latest update, if read) into an
 * engine goal. Returns null for anything that is not a usable goal.
 */
export function mapGoal(node, latestUpdate = null) {
  if (!node || typeof node !== 'object' || !node.id) return null;
  if (node.__typename && node.__typename !== 'AtlassianGoal') return null;
  const name = String(node.name || node.key || '').trim();
  if (!name) return null;
  const owner = node.owner && typeof node.owner === 'object' ? node.owner.name || null : null;
  const targetDate = toDate(node.dueDateEndedAt) || toDate(latestUpdate?.targetDateAt) || toDate(node.dueDateStartedAt);
  const goal = {
    id: node.id,
    name,
    description: String(node.description || '').trim(),
    status: mapGoalStatus(latestUpdate?.newState, { archived: node.archived === true }),
    owner,
    targetDate,
    url: node.url || null,
    source: SOURCE,
  };
  if (node.key) goal.key = node.key;
  if (node.parentGoalId) goal.parentId = node.parentGoalId;
  if (latestUpdate && Number.isFinite(latestUpdate.newScore)) goal.score = latestUpdate.newScore;
  if (latestUpdate?.createdAt) goal.lastUpdate = toDate(latestUpdate.createdAt);
  return goal;
}

/** Pull the first node of a Relay connection (used for latest-update lookups). */
export const firstNode = (connection) => connection?.edges?.[0]?.node || null;

/**
 * Read rows of a customQuery response. Each row becomes { [columnKey]: value },
 * where value is the hydrated object (single node), an array of hydrated
 * objects (list node), or a scalar.
 */
export function readCypherRows(json) {
  const edges = json?.data?.customQuery?.edges || [];
  const rows = [];
  for (const edge of edges) {
    const row = {};
    for (const col of edge?.node?.columns || []) {
      if (!col || !col.key) continue;
      const v = col.value;
      if (v && Array.isArray(v.nodes)) row[col.key] = v.nodes.map((n) => n?.data || (n?.id ? { id: n.id } : null)).filter(Boolean);
      else if (v && (v.data || v.id)) row[col.key] = v.data || { id: v.id };
      else if (v && 'value' in v) row[col.key] = v.value;
      else row[col.key] = v ?? null;
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Build { [issueKey]: [goalId] } from starmap_goalWork rows
 * ({ goal, items:[JiraWorkItem] }). Keeps only goals in `knownIds` if given.
 */
export function linksFromGoalWorkRows(rows, knownIds = null) {
  const links = {};
  for (const row of rows || []) {
    const goalId = row?.goal?.id;
    if (!goalId || (knownIds && !knownIds.has(goalId))) continue;
    const items = Array.isArray(row.items) ? row.items : row.item ? [row.item] : [];
    for (const item of items) {
      const key = item?.key;
      if (!key) continue;
      links[key] = links[key] || [];
      if (!links[key].includes(goalId)) links[key].push(goalId);
    }
  }
  return links;
}

/** Merge link maps without duplicates. */
export function mergeLinks(...maps) {
  const out = {};
  for (const m of maps) {
    for (const [key, ids] of Object.entries(m || {})) {
      out[key] = out[key] || [];
      for (const id of ids || []) if (!out[key].includes(id)) out[key].push(id);
    }
  }
  return out;
}

/** Jira work item ARI from site cloudId and numeric issue id. */
export const workItemAri = (cloudId, issueId) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;
export const userAri = (accountId) => `ari:cloud:identity::user/${accountId}`;

/**
 * Classify a TWG GraphQL error list into { code, reason, retry, fallback }.
 * `fallback` means "the persisted tier failed, try the curated tier".
 */
export function classifyErrors(errors) {
  const list = Array.isArray(errors) ? errors : [];
  if (!list.length) return null;
  const codes = list.map((e) => String(e?.extensions?.code || e?.extensions?.errorType || e?.extensions?.classification || '').toUpperCase());
  const text = list.map((e) => String(e?.message || '')).join(' | ');
  const has = (c) => codes.includes(c);
  if (has('QUERY_NOT_FOUND')) return { code: 'QUERY_NOT_FOUND', reason: 'The Starmap graph queries are not registered yet, or were registered less than a minute ago.', retry: false, fallback: true };
  if (has('QUERY_NOT_ACTIVE') || has('QUERY_MALFORMED') || has('NOT_OWNER')) return { code: codes.find(Boolean), reason: 'The registered graph query cannot be run by this app; re-register it (see twg/README.md).', retry: false, fallback: true };
  if (has('INSTALLATION_NOT_FOUND')) return { code: 'INSTALLATION_NOT_FOUND', reason: 'Starmap is not installed on this site for Teamwork Graph yet.', retry: false, fallback: false };
  if (has('FEATURE_UNAVAILABLE')) return { code: 'FEATURE_UNAVAILABLE', reason: 'Teamwork Graph is not available on this site.', retry: false, fallback: false };
  if (has('STORAGE_UNAVAILABLE') || /rate.?limit/i.test(text) || has('RATE_LIMIT_EXCEEDED')) return { code: 'BUSY', reason: 'Teamwork Graph is busy right now; try again in a minute.', retry: true, fallback: false };
  if (/operation name of the shape/i.test(text)) return { code: 'OPERATION_NAME', reason: 'Teamwork Graph rejected the request name.', retry: false, fallback: false };
  if (/scope|unauthori[sz]ed|forbidden|not allowed/i.test(text)) return { code: 'SCOPE', reason: 'Starmap has not been granted the Teamwork Graph goal scopes on this site.', retry: false, fallback: false };
  if (codes.some((c) => /VALIDATION/.test(c)) || /FieldUndefined|Unknown type|Validation error|Cannot query field/i.test(text)) return { code: 'SCHEMA', reason: 'Teamwork Graph schema changed: ' + text.slice(0, 160), retry: false, fallback: true };
  return { code: codes.find(Boolean) || 'UNKNOWN', reason: 'Teamwork Graph error: ' + text.slice(0, 160), retry: false, fallback: true };
}

// ---------------------------------------------------------------------------
// Network layer
// ---------------------------------------------------------------------------

class TwgError extends Error {
  constructor(info) {
    super(info.reason);
    this.info = info;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveQueryKeys(override) {
  const env = typeof process !== 'undefined' ? process.env || {} : {};
  return {
    goals: override?.goals || env.STARMAP_TWG_GOALS_KEY || QUERY_KEYS.goals || '',
    goalWork: override?.goalWork || env.STARMAP_TWG_GOALWORK_KEY || QUERY_KEYS.goalWork || '',
  };
}

/** Minimal wrapper: one TWG GraphQL call with deadline, one retry when busy. */
function makeCaller(twg, deadline) {
  return async function call(doc, variables, operationName) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = deadline - Date.now();
      if (left <= 150) throw new TwgError({ code: 'TIMEOUT', reason: 'Teamwork Graph took too long to answer.', fallback: false });
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new TwgError({ code: 'TIMEOUT', reason: 'Teamwork Graph took too long to answer.', fallback: false })), left);
      });
      let json;
      try {
        const res = await Promise.race([twg(doc, variables, operationName), timeout]);
        if (res && typeof res.json === 'function') {
          if (res.status === 401 || res.status === 403) throw new TwgError({ code: 'SCOPE', reason: 'Starmap has not been granted the Teamwork Graph goal scopes on this site.', fallback: false });
          if (res.status === 429 && attempt === 0) {
            await sleep(600);
            continue;
          }
          json = await Promise.race([res.json(), timeout]);
        } else {
          json = res; // bridge-style { data, errors }
        }
      } catch (e) {
        if (e instanceof TwgError) throw e;
        throw new TwgError({ code: 'NETWORK', reason: 'Could not reach Teamwork Graph: ' + String(e?.message || e).slice(0, 120), fallback: false });
      } finally {
        clearTimeout(timer);
      }
      const info = classifyErrors(json?.errors);
      // TWG answers HTTP 200 with data.<field> = null and the reason in errors[].
      const noData = !json?.data || Object.values(json.data).every((v) => v == null);
      if (info && noData) {
        if (info.retry && attempt === 0 && deadline - Date.now() > 1500) {
          await sleep(600);
          continue;
        }
        throw new TwgError(info);
      }
      return json; // may carry partial errors alongside data
    }
    throw new TwgError({ code: 'BUSY', reason: 'Teamwork Graph is busy right now; try again in a minute.', fallback: false });
  };
}

/** Run doc with the full goal selection; if the schema rejects it, retry with the minimal one. */
async function withGoalFields(run) {
  try {
    return await run(GOAL_FIELDS_FULL);
  } catch (e) {
    if (e instanceof TwgError && e.info.code === 'SCHEMA') return run(GOAL_FIELDS_MIN);
    throw e;
  }
}

// Stop paging early (keeping what we have) when less than this is left for status lookups.
const RESERVE_MS = 2500;

async function safe(fn) {
  try {
    return await fn();
  } catch {
    return null;
  }
}

async function pageCustomQuery(call, op, queryKey, goalFields, deadline, notes) {
  const rows = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    if (page > 0 && deadline - Date.now() < RESERVE_MS) {
      notes.push('Teamwork Graph was slow, so only part of the results were read.');
      break;
    }
    const json = await call(customQueryDoc(op, goalFields), { queryKey, queryParams: {}, after }, op);
    rows.push(...readCypherRows(json));
    const info = json?.data?.customQuery?.pageInfo;
    if (!info?.hasNextPage || !info.endCursor) break;
    after = info.endCursor;
  }
  return rows;
}

async function pageUserGoals(call, accountId, goalFields, deadline, notes) {
  const nodes = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    if (page > 0 && deadline - Date.now() < RESERVE_MS) {
      notes.push('Teamwork Graph was slow, so only part of your goals were read.');
      break;
    }
    const json = await call(userGoalsDoc(goalFields), { userId: userAri(accountId), after }, 'starmap_userGoals');
    const conn = json?.data?.atlassianUserGoalsAndProjects;
    for (const e of conn?.edges || []) if (e?.node?.__typename === 'AtlassianGoal' || (e?.node?.id && !e?.node?.__typename)) nodes.push(e.node);
    if (!conn?.pageInfo?.hasNextPage || !conn.pageInfo.endCursor) break;
    after = conn.pageInfo.endCursor;
  }
  return nodes;
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Latest update per goal id, batched with aliases. Failures just leave status unknown. */
async function latestUpdates(call, goalIds, notes) {
  const byId = new Map();
  for (const ids of chunk(goalIds.slice(0, MAX_STATUS_LOOKUPS), ALIAS_BATCH)) {
    const vars = Object.fromEntries(ids.map((id, i) => [`g${i}`, id]));
    try {
      const json = await call(goalUpdatesDoc(ids.length), vars, 'starmap_goalUpdates');
      ids.forEach((id, i) => {
        const node = firstNode(json?.data?.[`g${i}`]);
        if (node) byId.set(id, node);
      });
    } catch (e) {
      notes.push('Goal status unavailable for some goals: ' + (e.info?.reason || e.message));
      if (e.info?.code === 'TIMEOUT') break;
    }
  }
  if (goalIds.length > MAX_STATUS_LOOKUPS) notes.push(`Status read for the first ${MAX_STATUS_LOOKUPS} goals only.`);
  return byId;
}

/** Goals linked to the given work items ({ key, id }), batched with aliases. */
async function linksForWorkItems(call, cloudId, workItems, notes) {
  const links = {};
  const usable = (workItems || []).filter((w) => w && w.key && w.id).slice(0, MAX_LINK_LOOKUPS);
  for (const items of chunk(usable, ALIAS_BATCH)) {
    const vars = Object.fromEntries(items.map((w, i) => [`w${i}`, workItemAri(cloudId, w.id)]));
    try {
      const json = await call(workItemGoalsDoc(items.length), vars, 'starmap_workItemGoals');
      items.forEach((w, i) => {
        const ids = (json?.data?.[`w${i}`]?.edges || []).map((e) => e?.node?.id).filter(Boolean);
        if (ids.length) links[w.key] = [...new Set(ids)];
      });
    } catch (e) {
      notes.push('Goal links unavailable for some work items: ' + (e.info?.reason || e.message));
      if (e.info?.code === 'TIMEOUT') break;
    }
  }
  return links;
}

async function defaultClient() {
  const api = await import('@forge/api');
  const asUser = api.asUser || api.default?.asUser;
  const route = api.route || api.default?.route;
  const user = asUser();
  if (typeof user.requestTeamworkGraph !== 'function') {
    throw new TwgError({ code: 'SDK', reason: 'This @forge/api version has no Teamwork Graph support.', fallback: false });
  }
  return {
    twg: (query, variables, operationName) => user.requestTeamworkGraph(query, variables, operationName),
    // Only two fixed reads, so the route stays a literal template.
    jira: async (what) => {
      const path = what === 'tenant' ? route`/_edge/tenant_info` : route`/rest/api/3/myself`;
      const res = await user.requestJira(path, { headers: { Accept: 'application/json' } });
      return res.ok ? res.json() : null;
    },
  };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Read Atlassian goals through Teamwork Graph, as the signed-in user.
 * Must be called from a user context (resolver, Rovo action), never asApp.
 *
 * @param {object} [opts]
 * @param {string} [opts.accountId]  current user's Atlassian accountId (resolver context); fetched from /myself if absent
 * @param {string} [opts.cloudId]    site cloudId (resolver context); needed only for opts.workItems
 * @param {{key:string,id:string}[]} [opts.workItems]  Jira items (numeric id) to check for goal links in the curated tier
 * @param {{goals?:string,goalWork?:string}} [opts.queryKeys] persisted query keys (UUIDs)
 * @param {number} [opts.timeoutMs=8000]
 * @param {object} [opts.client]     test seam: { twg(query, variables, op), jira(path) }
 * @returns {Promise<{available:boolean, reason?:string, mode?:'persisted'|'curated', goals:object[], links:object, notes:string[]}>}
 */
export async function loadAtlassianGoals(opts = {}) {
  const deadline = Date.now() + (opts.timeoutMs || TIME_BUDGET_MS);
  const notes = [];
  const unavailable = (reason, code) => ({ available: false, reason, code, goals: [], links: {}, notes });
  try {
    const client = opts.client || (await defaultClient());
    const call = makeCaller(client.twg, deadline);
    const keys = resolveQueryKeys(opts.queryKeys);

    let goalNodes = null;
    let links = {};
    let mode = 'curated';

    // Tier 1: persisted queries (all goals the user can see + all existing links).
    if (keys.goals) {
      try {
        const rows = await withGoalFields((f) => pageCustomQuery(call, 'starmap_goals', keys.goals, f, deadline, notes));
        goalNodes = rows.map((r) => r.goal).filter(Boolean);
        mode = 'persisted';
      } catch (e) {
        if (!(e instanceof TwgError) || !e.info.fallback) throw e;
        notes.push(e.info.reason + ' Showing your own goals instead.');
      }
    }
    if (keys.goalWork && mode === 'persisted') {
      try {
        const rows = await pageCustomQuery(call, 'starmap_goalWork', keys.goalWork, GOAL_FIELDS_MIN, deadline, notes);
        links = linksFromGoalWorkRows(rows);
      } catch (e) {
        if (!(e instanceof TwgError) || !e.info.fallback) throw e;
        notes.push('Existing goal links could not be read: ' + e.info.reason);
      }
    }

    // Tier 2: curated field, no registration needed.
    if (!goalNodes) {
      let accountId = opts.accountId;
      if (!accountId && client.jira) accountId = await safe(() => client.jira('myself')).then((me) => me?.accountId);
      if (!accountId) return unavailable('Could not identify the signed-in user for Teamwork Graph.', 'NO_USER');
      goalNodes = await withGoalFields((f) => pageUserGoals(call, accountId, f, deadline, notes));
      if (!keys.goals) notes.push('Showing goals you own, follow or contribute to. Register the Starmap graph queries to see every goal.');
    }

    // De-duplicate and read the latest status update for each goal.
    const seen = new Map();
    for (const n of goalNodes) if (n?.id && !seen.has(n.id)) seen.set(n.id, n);
    const updates = await latestUpdates(call, [...seen.keys()], notes);
    const goals = [...seen.values()].map((n) => mapGoal(n, updates.get(n.id))).filter(Boolean);
    const knownIds = new Set(goals.map((g) => g.id));

    // Links for specific work items (curated, needs cloudId + numeric ids).
    if (opts.workItems?.length) {
      let cloudId = opts.cloudId;
      if (!cloudId && client.jira) cloudId = await safe(() => client.jira('tenant')).then((t) => t?.cloudId);
      if (cloudId) links = mergeLinks(links, await linksForWorkItems(call, cloudId, opts.workItems, notes));
    }

    // Only keep links to goals we actually return.
    for (const key of Object.keys(links)) {
      links[key] = links[key].filter((id) => knownIds.has(id));
      if (!links[key].length) delete links[key];
    }

    const result = { available: true, mode, goals: goals.sort((a, b) => a.name.localeCompare(b.name)), links, notes };
    if (!goals.length) result.reason = 'No Atlassian goals found. If your site has goals, check that an admin granted Starmap the Teamwork Graph goal scopes.';
    return result;
  } catch (e) {
    if (e instanceof TwgError) return unavailable(e.info.reason, e.info.code);
    return unavailable('Teamwork Graph is unavailable: ' + String(e?.message || e).slice(0, 160), 'UNKNOWN');
  }
}
