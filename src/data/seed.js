// Demo universe seeder. Runs inside the `seed-queue` consumer (as the app,
// up to 15 minutes), so the UI stays responsive and shows live progress.
//
// Steps: goals -> epics -> child issues (parent = epic) -> customer requests
// -> transitions (Done / In Progress) -> `starmap` properties -> history.
// Placeholder keys from demoUniverse.js ('EP-1', 'IS-1', 'RQ-1') are mapped
// to the real Jira keys as they are created.

import { publishGlobal } from '@forge/realtime';
import { DEMO, DEMO_NOW, DEMO_HISTORY } from './demoUniverse.js';
import * as jira from './jira.js';
import * as store from './goals.js';

const CHANNEL = 'starmap-events';
const DAY = 86400000;
const asApp = true;
const DEMO_LABEL = 'starmap-demo';

const DONE_RE = /^(done|closed|resolved|cancell?ed|won't do)$/i;
const PROGRESS_RE = /in progress|in review|doing/i;

/** Shift a DEMO_NOW-relative date so the story is "as of today". */
export function shiftDate(iso, offsetMs) {
  return iso ? new Date(Date.parse(iso) + offsetMs).toISOString() : null;
}

/** Re-date demo history so its last entry is today (keeps the day spacing). */
export function redateHistory(history, today = new Date()) {
  if (!history?.length) return [];
  const last = Date.parse(`${history[history.length - 1].date}T00:00:00Z`);
  const todayUtc = Date.parse(`${today.toISOString().slice(0, 10)}T00:00:00Z`);
  const shift = todayUtc - last;
  return history.map((h) => ({
    ...h,
    date: new Date(Date.parse(`${h.date}T00:00:00Z`) + shift).toISOString().slice(0, 10),
  }));
}

async function setStatus(status) {
  const value = { ...status, at: new Date().toISOString() };
  await store.setValue('seed:status', value);
  try {
    await publishGlobal(CHANNEL, { type: 'seed', ...value });
  } catch {
    // progress events are best-effort
  }
  return value;
}

function baseFields(projectKey, typeId, item, labels = []) {
  return {
    project: { key: projectKey },
    issuetype: { id: typeId },
    summary: String(item.summary).slice(0, 250),
    description: jira.textToAdf(item.description),
    labels: [DEMO_LABEL, ...labels],
  };
}

/** Create a list of demo items, recording placeholder -> real key. */
async function createAll(items, toFields, keyMap, failures) {
  if (!items.length) return;
  const results = await jira.createIssues(items.map(toFields), { asApp });
  results.forEach((r, i) => {
    if (r?.key) keyMap.set(items[i].key, r.key);
    else failures.push(`${items[i].key}: ${r?.error || 'not created'}`);
  });
}

/**
 * Seed the demo universe into `projectKey`.
 * Idempotent: returns early when this project is already seeded unless `force`.
 */
export async function runSeed({ projectKey, force = false, jobToken = null }) {
  const current = (await store.getValue('seed:status')) || {};
  if (current.state === 'done' && current.projectKey === projectKey && !force) return current;
  // A redelivered event for a job that already failed or finished must not create duplicates.
  if (jobToken && current.jobToken && current.jobToken !== jobToken) return current;
  if (jobToken && current.jobToken === jobToken && current.step && current.step !== 'queued') {
    return setStatus({ ...current, state: 'error', error: 'Seeding was interrupted. Run it again with force.' });
  }

  const { goals, epics, issues, requests } = DEMO;
  const total = goals.length + epics.length + issues.length + requests.length + 3;
  let status = { state: 'running', step: 'goals', done: 0, total, projectKey, jobToken, error: null };
  const progress = async (step, add = 0) => {
    status = await setStatus({ ...status, step, done: Math.min(total, status.done + add) });
  };
  await progress('goals');

  try {
    // 1. Goals (demo ids are stable, so reseeding overwrites rather than duplicates).
    for (const g of goals) await store.saveGoal({ ...g, source: 'starmap' });
    await progress('epics', goals.length);

    // 2. Issue types for this project (company- or team-managed).
    const types = await jira.resolveIssueTypes(projectKey, { asApp });
    const epicType = types.epicTypeId || types.storyTypeId;
    const storyType = types.storyTypeId;
    const requestType = types.taskTypeId || types.storyTypeId;
    if (!storyType) throw new Error(`Project ${projectKey} has no Story or Task issue type.`);

    const keyMap = new Map();
    const failures = [];

    // 3. Epics.
    await createAll(epics, (e) => baseFields(projectKey, epicType, e), keyMap, failures);
    await progress('issues', epics.length);

    // 4. Child issues, parented to the real epic key (only if an Epic type exists).
    await createAll(
      issues,
      (i) => {
        const fields = baseFields(projectKey, storyType, i);
        const parentKey = types.epicTypeId && i.epicKey ? keyMap.get(i.epicKey) : null;
        if (parentKey) fields.parent = { key: parentKey };
        return fields;
      },
      keyMap,
      failures
    );
    await progress('requests', issues.length);

    // 5. Customer requests (evidence): labelled so Starmap treats them as requests.
    await createAll(
      requests,
      (r) => baseFields(projectKey, requestType, r, ['customer-request', `org-${jira.orgSlug(r.org)}`]),
      keyMap,
      failures
    );
    await progress('statuses', requests.length);

    // 6. Statuses: finished epics/requests to Done, active work to In Progress.
    const all = [...epics, ...issues, ...requests].filter((x) => keyMap.has(x.key));
    await jira.mapLimit(all, 4, async (x) => {
      const key = keyMap.get(x.key);
      try {
        if (DONE_RE.test(x.status || '')) await jira.transitionToCategory(key, 'done', { asApp });
        else if (PROGRESS_RE.test(x.status || '')) await jira.transitionToCategory(key, 'indeterminate', { asApp });
      } catch (err) {
        failures.push(`${key} transition: ${err.message}`);
      }
    });
    await progress('links', 1);

    // 7. Starmap properties: pre-linked goals, outcomes, backdated activity, people.
    //    Written after transitions so `activityStampedAt` is newer than Jira's `updated`.
    const offset = Date.now() - Date.parse(DEMO_NOW);
    await jira.mapLimit(all, 5, async (x) => {
      const key = keyMap.get(x.key);
      const stampedAt = new Date().toISOString();
      const isRequest = requests.includes(x);
      const value = {
        goalIds: isRequest ? [] : x.goalIds || [],
        linkedBy: 'seed',
        confidence: null,
        reasons: x.goalIds?.length ? ['Linked in the demo universe'] : [],
        at: stampedAt,
        ...(x.outcome ? { outcome: x.outcome } : {}),
        ...(x.updated ? { lastActivity: shiftDate(x.updated, offset), activityStampedAt: stampedAt } : {}),
        ...(x.assignee ? { assignee: x.assignee } : {}),
        ...(x.resolvedBy ? { resolvedBy: x.resolvedBy } : {}),
        ...(x.org ? { org: x.org } : {}),
        demo: true,
      };
      try {
        await jira.setProperty(key, value, { asApp });
      } catch (err) {
        failures.push(`${key} property: ${err.message}`);
      }
    });
    await progress('history', 1);

    // 8. Time-lapse history, re-dated so the last entry is today.
    await store.setHistory(redateHistory(DEMO_HISTORY));

    // Focus the map on the demo project, keeping only Atlassian goals that have
    // work in it, so the demo story is clear. Users can widen the scope any time.
    await store.saveConfig({ projectKeys: [projectKey], atlassianGoals: 'linked' });

    return setStatus({
      ...status,
      state: 'done',
      step: 'done',
      done: total,
      created: keyMap.size,
      warnings: failures.slice(0, 20),
      error: null,
    });
  } catch (err) {
    console.error('Starmap seed failed', err);
    return setStatus({ ...status, state: 'error', error: err.message || String(err) });
  }
}
