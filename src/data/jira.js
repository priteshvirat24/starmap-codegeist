// Jira data access for Starmap.
//
// Everything that talks to the Jira REST API lives here, so the service layer
// only deals with plain engine-shaped data. Each function takes `asApp`:
//   - false (default): call as the signed-in user (resolvers, Rovo actions)
//   - true: call as the app (triggers, queue consumers, scheduled jobs)

import { asApp as appClient, asUser as userClient, route } from '@forge/api';

export { route };

export const PROPERTY_KEY = 'starmap';
const DEFAULT_CAP = 300; // newest N work items when no projects are configured
const PROJECT_CAP = 1000; // upper bound when the admin picked specific projects
const PAGE_SIZE = 100; // search/jql returns at most 100 issues per page with fields
const BULK_SIZE = 50; // POST /issue/bulk accepts at most 50 issues per call
const MAX_RETRIES = 3;

const SEARCH_FIELDS = [
  'summary',
  'description',
  'status',
  'issuetype',
  'parent',
  'assignee',
  'updated',
  'created',
  'labels',
  'project',
];

// ---------------------------------------------------------------------------
// Low-level request helper
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function client(asApp) {
  return asApp ? appClient() : userClient();
}

// Turn a Jira error body into a readable message.
async function errorMessage(res) {
  let detail = '';
  try {
    const body = await res.json();
    const msgs = [...(body.errorMessages || []), ...Object.values(body.errors || {})];
    detail = msgs.join('; ');
  } catch {
    // body was not JSON; keep the status text only
  }
  return `Jira ${res.status} ${res.statusText || ''}${detail ? `: ${detail}` : ''}`.trim();
}

/**
 * Call Jira and return parsed JSON (or null for 204). Retries on 429 / 5xx
 * using Retry-After when Jira sends it. Throws an Error with `.status` on failure.
 */
export async function jira(path, { method = 'GET', body, asApp = false } = {}) {
  const init = { method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  for (let attempt = 0; ; attempt++) {
    const res = await client(asApp).requestJira(path, init);
    if (res.ok) {
      if (res.status === 204) return null;
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < MAX_RETRIES) {
      const retryAfter = Number(res.headers?.get?.('Retry-After')) || 0;
      await sleep(retryAfter ? retryAfter * 1000 : 500 * 2 ** attempt);
      continue;
    }
    const err = new Error(await errorMessage(res));
    err.status = res.status;
    throw err;
  }
}

// Run async work over a list with a small concurrency limit (Jira rate limits).
export async function mapLimit(list, limit, fn) {
  const results = new Array(list.length);
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const i = next++;
      results[i] = await fn(list[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return results;
}

// ---------------------------------------------------------------------------
// ADF helpers (Atlassian Document Format)
// ---------------------------------------------------------------------------

/** Flatten an ADF document (or plain string) into plain text. */
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention') return node.attrs?.text || '';
  if (node.type === 'inlineCard') return node.attrs?.url || '';
  const inner = (node.content || []).map(adfToText).join('');
  const block = ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'];
  return block.includes(node.type) ? `${inner}\n` : inner;
}

const adfText = (text) => ({ type: 'text', text: String(text) });
export const adfParagraph = (text) => ({ type: 'paragraph', content: text ? [adfText(text)] : [] });
export const adfHeading = (text, level = 3) => ({ type: 'heading', attrs: { level }, content: [adfText(text)] });
export const adfBullets = (lines) => ({
  type: 'bulletList',
  content: lines.map((line) => ({ type: 'listItem', content: [adfParagraph(line)] })),
});

/** Wrap ADF block nodes in a document. */
export const adfDoc = (blocks) => ({ type: 'doc', version: 1, content: blocks });

/** Plain text (blank-line separated paragraphs) -> ADF document. */
export function textToAdf(text) {
  const paragraphs = String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return adfDoc(paragraphs.length ? paragraphs.map(adfParagraph) : [adfParagraph('')]);
}

// ---------------------------------------------------------------------------
// Normalising Jira issues into engine data
// ---------------------------------------------------------------------------

const DONE_NAME = 'Done';

function titleCase(slug) {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** "org-acme-corp" label -> "Acme Corp". */
export function orgFromLabels(labels = []) {
  const label = labels.find((l) => /^org-/i.test(l));
  return label ? titleCase(label.slice(4)) : null;
}

export const orgSlug = (org) =>
  String(org || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function isEpicType(issuetype) {
  return issuetype?.hierarchyLevel === 1 || /^epic$/i.test(issuetype?.name || '');
}

function isRequest(fields) {
  return fields.project?.projectTypeKey === 'service_desk' || (fields.labels || []).includes('customer-request');
}

/**
 * Demo data can't backdate Jira's `updated`, so the seeder stores a
 * `lastActivity` in the property. We trust it until someone really edits the
 * issue after it was stamped (Jira `updated` moves past the stamp).
 */
function effectiveUpdated(fields, prop) {
  const jiraUpdated = fields.updated || null;
  if (!prop?.lastActivity) return jiraUpdated;
  const stamp = Date.parse(prop.activityStampedAt || prop.at || 0);
  const edited = jiraUpdated && Date.parse(jiraUpdated) > stamp + 10 * 60 * 1000;
  return edited ? jiraUpdated : prop.lastActivity;
}

/**
 * Classify one Jira issue into { kind: 'epic'|'issue'|'request'|'skip', item }.
 * Engine-only `status` is normalised to "Done" for any done-category status
 * so custom workflow names ("Shipped") still count as finished.
 */
export function normalizeIssue(raw) {
  const f = raw.fields || {};
  const prop = raw.properties?.[PROPERTY_KEY] || null;
  const done = f.status?.statusCategory?.key === 'done';
  const base = {
    key: raw.key,
    id: raw.id,
    summary: f.summary || '',
    description: adfToText(f.description).trim().slice(0, 4000),
    status: done ? DONE_NAME : f.status?.name || 'To Do',
    statusName: f.status?.name || null,
    projectKey: f.project?.key || null,
  };

  if (f.issuetype?.subtask || f.issuetype?.hierarchyLevel === -1) return { kind: 'skip' };

  if (isRequest(f)) {
    return {
      kind: 'request',
      item: {
        ...base,
        org: prop?.org || orgFromLabels(f.labels) || null,
        created: f.created || null,
        resolvedBy: done ? f.assignee?.displayName || prop?.resolvedBy || null : null,
      },
    };
  }

  const link = {
    goalIds: Array.isArray(prop?.goalIds) ? prop.goalIds : [],
    linkedBy: prop?.linkedBy || null,
    linkConfidence: typeof prop?.confidence === 'number' ? prop.confidence : null,
    linkReasons: Array.isArray(prop?.reasons) ? prop.reasons.slice(0, 6) : [],
    rejectedGoalIds: Array.isArray(prop?.rejectedGoalIds) ? prop.rejectedGoalIds : [],
    updated: effectiveUpdated(f, prop),
    jiraUpdated: f.updated || null,
  };

  if (isEpicType(f.issuetype)) {
    return { kind: 'epic', item: { ...base, ...link, outcome: prop?.outcome || null } };
  }

  const parent = f.parent;
  const epicKey = parent && isEpicType(parent.fields?.issuetype) ? parent.key : null;
  return {
    kind: 'issue',
    item: {
      ...base,
      ...link,
      epicKey,
      assignee: f.assignee?.displayName || prop?.assignee || null,
      assigneeAccountId: f.assignee?.accountId || null,
    },
  };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

function buildJql(projectKeys) {
  // The enhanced search endpoint rejects unbounded JQL, so always bound it.
  const bound = projectKeys?.length
    ? `project in (${projectKeys.map((k) => `"${String(k).replace(/"/g, '')}"`).join(',')})`
    : 'updated >= -365d';
  return `${bound} ORDER BY updated DESC`;
}

/** Page through POST /rest/api/3/search/jql until `cap` issues are read. */
export async function searchIssues({ jql, cap, asApp = false }) {
  const out = [];
  let nextPageToken;
  do {
    const page = await jira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      asApp,
      body: {
        jql,
        fields: SEARCH_FIELDS,
        properties: [PROPERTY_KEY],
        maxResults: Math.min(PAGE_SIZE, cap - out.length),
        ...(nextPageToken ? { nextPageToken } : {}),
      },
    });
    out.push(...(page?.issues || []));
    nextPageToken = page?.isLast ? undefined : page?.nextPageToken;
  } while (nextPageToken && out.length < cap);
  return out;
}

/**
 * Load epics, issues and customer requests in engine shape (without goals).
 * Respects config.projectKeys; otherwise the newest 300 items the caller can see.
 */
export async function loadWorkItems({ projectKeys = null, asApp = false } = {}) {
  const cap = projectKeys?.length ? PROJECT_CAP : DEFAULT_CAP;
  const raw = await searchIssues({ jql: buildJql(projectKeys), cap, asApp });
  const data = { epics: [], issues: [], requests: [] };
  for (const issue of raw) addNormalized(data, normalizeIssue(issue));
  return data;
}

/** Push a normalised issue into the right bucket (no duplicates). */
export function addNormalized(data, { kind, item }) {
  const bucket = { epic: data.epics, issue: data.issues, request: data.requests }[kind];
  if (bucket && !bucket.some((x) => x.key === item.key)) bucket.push(item);
}

/** Fetch one issue in the same shape as the search (used when it fell outside the cap). */
export async function getIssue(key, { asApp = false } = {}) {
  const raw = await jira(
    route`/rest/api/3/issue/${key}?fields=${SEARCH_FIELDS.join(',')}&properties=${PROPERTY_KEY}`,
    { asApp }
  );
  return normalizeIssue(raw);
}

// ---------------------------------------------------------------------------
// Issue properties (where Starmap links live)
// ---------------------------------------------------------------------------

export async function getProperty(key, { asApp = false } = {}) {
  try {
    const res = await jira(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, { asApp });
    return res?.value ?? null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

export async function setProperty(key, value, { asApp = false } = {}) {
  await jira(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, { method: 'PUT', body: value, asApp });
}

export async function deleteProperty(key, { asApp = false } = {}) {
  try {
    await jira(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, { method: 'DELETE', asApp });
  } catch (err) {
    if (err.status !== 404) throw err;
  }
}

// ---------------------------------------------------------------------------
// Projects, issue types, creation, transitions
// ---------------------------------------------------------------------------

/** Projects the caller can see: [{ key, name, type, style }]. */
export async function listProjects({ asApp = false } = {}) {
  const out = [];
  for (let startAt = 0; startAt < 500; startAt += 50) {
    const page = await jira(route`/rest/api/3/project/search?maxResults=50&startAt=${startAt}&orderBy=name`, { asApp });
    for (const p of page?.values || []) {
      out.push({ key: p.key, name: p.name, type: p.projectTypeKey, style: p.style || null, id: p.id });
    }
    if (page?.isLast !== false) break;
  }
  return out;
}

/**
 * Find the Epic and standard (Story/Task) issue type ids for a project.
 * Works for both company-managed (shared schemes) and team-managed projects,
 * because GET /project/{key} returns only the types available in that project.
 */
export async function resolveIssueTypes(projectKey, { asApp = false } = {}) {
  const project = await jira(route`/rest/api/3/project/${projectKey}`, { asApp });
  const types = (project?.issueTypes || []).filter((t) => !t.subtask);
  const epic = types.find((t) => t.hierarchyLevel === 1) || types.find((t) => /^epic$/i.test(t.name));
  const standard = types.filter((t) => (t.hierarchyLevel ?? 0) === 0);
  const pick = (re) => standard.find((t) => re.test(t.name));
  const story = pick(/^story$/i) || pick(/^task$/i) || standard[0] || null;
  const task = pick(/^task$/i) || story;
  return {
    projectId: project?.id,
    projectType: project?.projectTypeKey,
    style: project?.style || null,
    epicTypeId: epic?.id || null,
    storyTypeId: story?.id || null,
    taskTypeId: task?.id || null,
  };
}

/** Create one issue. `fields` is Jira's create payload. Returns { id, key }. */
export async function createIssue(fields, { asApp = false } = {}) {
  return jira(route`/rest/api/3/issue`, { method: 'POST', body: { fields }, asApp });
}

/**
 * Create many issues via POST /issue/bulk in chunks of 50. Returns an array
 * aligned with `list` of { key } or { error }. Items that fail with a `parent`
 * are retried once without it, so a project that rejects the hierarchy still
 * gets the work item (the link is then recorded by Starmap only).
 */
export async function createIssues(list, { asApp = false } = {}) {
  const results = new Array(list.length);
  for (let start = 0; start < list.length; start += BULK_SIZE) {
    const chunk = list.slice(start, start + BULK_SIZE);
    const res = await jira(route`/rest/api/3/issue/bulk`, {
      method: 'POST',
      asApp,
      body: { issueUpdates: chunk.map((fields) => ({ fields })) },
    });
    const failed = new Map((res?.errors || []).map((e) => [e.failedElementNumber, e]));
    const created = [...(res?.issues || [])];
    for (let i = 0; i < chunk.length; i++) {
      if (!failed.has(i)) {
        results[start + i] = { key: created.shift()?.key };
        continue;
      }
      const err = failed.get(i);
      const msg = JSON.stringify(err.elementErrors?.errors || err.elementErrors?.errorMessages || err);
      if (chunk[i].parent) {
        const { parent, ...rest } = chunk[i];
        try {
          const one = await createIssue(rest, { asApp });
          results[start + i] = { key: one.key, parentDropped: true };
          continue;
        } catch (e) {
          results[start + i] = { error: `${msg}; retry without parent: ${e.message}` };
          continue;
        }
      }
      results[start + i] = { error: msg };
    }
  }
  return results;
}

/**
 * Move an issue to any status in a status category ('done', 'indeterminate'
 * = in progress, 'new'). Workflows differ per project, so we pick whichever
 * available transition lands in that category. Returns true on success.
 */
export async function transitionToCategory(key, category, { asApp = false } = {}) {
  const res = await jira(route`/rest/api/3/issue/${key}/transitions`, { asApp });
  const t = (res?.transitions || []).find((x) => x.to?.statusCategory?.key === category);
  if (!t) return false;
  await jira(route`/rest/api/3/issue/${key}/transitions`, { method: 'POST', body: { transition: { id: t.id } }, asApp });
  return true;
}

/** Site base URL (fallback when the resolver context has no siteUrl). */
export async function getSiteUrl({ asApp = false } = {}) {
  try {
    const info = await jira(route`/rest/api/3/serverInfo`, { asApp });
    return info?.baseUrl || null;
  } catch {
    return null;
  }
}
