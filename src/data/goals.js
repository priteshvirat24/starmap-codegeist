// Goals and other app state in Forge KVS (key-value storage).
//
// Keys:
//   goal:<id>      -> goal object { id, name, description, status, owner, targetDate, source }
//   config         -> { projectKeys: string[] | null }
//   history        -> [{ date, score, goals }]
//   heal:<batchId> -> heal batch for Undo, heal:last -> batchId
//   seed:status    -> demo seeding progress

import { kvs, WhereConditions } from '@forge/kvs';

const GOAL_PREFIX = 'goal:';
const MAX_NAME = 120;
const MAX_TEXT = 2000;

/** All goals, sorted by name. Pages through KVS with a cursor. */
export async function listGoals() {
  const goals = [];
  let cursor;
  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith(GOAL_PREFIX)).limit(100);
    if (cursor) query = query.cursor(cursor);
    const page = await query.getMany();
    for (const r of page.results || []) if (r.value) goals.push(r.value);
    cursor = page.nextCursor;
  } while (cursor);
  return goals.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/**
 * True for ids Starmap stores in KVS. Atlassian goals from Teamwork Graph use
 * ARIs ("ari:cloud:townsquare:...") which are read-only and must never become
 * KVS keys (":" and "/" are not valid there).
 */
export const isStoredGoalId = (id) => typeof id === 'string' && /^[A-Za-z0-9_\-.]+$/.test(id);

export async function getGoal(id) {
  return isStoredGoalId(id) ? (await kvs.get(GOAL_PREFIX + id)) || null : null;
}

/** Find a goal by id, or by name (case-insensitive) as Rovo users type names. */
export async function findGoal(idOrName) {
  const byId = await getGoal(idOrName);
  if (byId) return byId;
  const needle = String(idOrName || '').trim().toLowerCase();
  const goals = await listGoals();
  return goals.find((g) => g.name.toLowerCase() === needle) || goals.find((g) => g.name.toLowerCase().includes(needle)) || null;
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

/** Validate and store a goal. Generates an id for new goals. Returns the stored goal. */
export async function saveGoal(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('A goal needs a name.');
  if (input.id && String(input.id).startsWith('ari:')) throw new Error('Atlassian goals are read-only in Starmap. Edit them in Atlassian Goals.');
  const id = input.id || `${slugify(name) || 'goal'}-${Math.random().toString(36).slice(2, 7)}`;
  if (!isStoredGoalId(id)) throw new Error('Goal id may only contain letters, numbers, - _ .');
  const goal = {
    id,
    name: name.slice(0, MAX_NAME),
    description: clip(input.description, MAX_TEXT) || '',
    status: clip(input.status, 40) || 'On track',
    owner: clip(input.owner, 120),
    targetDate: clip(input.targetDate, 30),
    source: input.source === 'atlassian' ? 'atlassian' : 'starmap',
  };
  await kvs.set(GOAL_PREFIX + id, goal);
  return goal;
}

export async function deleteGoal(id) {
  if (!id) throw new Error('Goal id is required.');
  if (!isStoredGoalId(id)) throw new Error('Atlassian goals are read-only in Starmap. Archive them in Atlassian Goals.');
  await kvs.delete(GOAL_PREFIX + id);
}

// ---- small typed wrappers for the other keys --------------------------------

export async function getConfig() {
  const c = (await kvs.get('config')) || {};
  return { projectKeys: c.projectKeys || null, atlassianGoals: c.atlassianGoals || 'all' };
}

/**
 * Scope of the star map.
 *  projectKeys:    null = newest work across every project the user can see.
 *  atlassianGoals: 'all' (every Atlassian goal the user can see), 'linked' (only
 *                  goals with work in scope) or 'none' (Starmap goals only).
 */
export async function saveConfig({ projectKeys = null, atlassianGoals = 'all' } = {}) {
  const keys = Array.isArray(projectKeys) && projectKeys.length ? projectKeys.map(String).slice(0, 50) : null;
  const mode = ['all', 'linked', 'none'].includes(atlassianGoals) ? atlassianGoals : 'all';
  const config = { projectKeys: keys, atlassianGoals: mode };
  await kvs.set('config', config);
  return config;
}

export async function getHistory() {
  return (await kvs.get('history')) || [];
}

export async function setHistory(history) {
  await kvs.set('history', history.slice(-120));
}

export const getValue = (key) => kvs.get(key);
export const setValue = (key, value) => kvs.set(key, value);
export const deleteValue = (key) => kvs.delete(key);
