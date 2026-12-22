// Starmap function entry points (wired in manifest.yml):
//   handler        - resolver for the Custom UI star map and the UI Kit issue panel
//   onIssueEvent   - Jira created/updated issue trigger ("live new star")
//   dailySnapshot  - scheduled trigger that records alignment history
//   Rovo actions   - re-exported from ./rovo.js

import ResolverModule from '@forge/resolver';
import * as service from './service.js';

export { getAlignment, checkGoalFit, findDarkGoals, suggestFeatures, explainIssue, healAlignment } from './rovo.js';

// Works with both the Forge bundler and plain Node ESM (CommonJS default interop).
const Resolver = ResolverModule.default ?? ResolverModule;
const resolver = new Resolver();

/**
 * Register a resolver that never throws: errors come back as
 * `{ error: { message } }` so the UI can show them instead of a blank screen.
 */
function define(name, fn) {
  resolver.define(name, async ({ payload = {}, context = {} }) => {
    try {
      const result = await fn(payload || {}, context || {});
      return result === undefined ? { ok: true } : result;
    } catch (err) {
      console.error(`Starmap resolver ${name} failed`, err);
      const denied = err?.status === 401 || err?.status === 403;
      return {
        error: {
          message: denied
            ? `You don't have permission to do that in Jira. (${err.message})`
            : err?.message || 'Something went wrong.',
          status: err?.status || null,
        },
      };
    }
  });
}

define('getStarmap', (_p, ctx) => service.getStarmap({ siteUrl: ctx.siteUrl }));
define('heal', (p) => service.heal({ keys: p.keys, actor: p.keys?.length ? 'human' : 'auto' }));
define('undoHeal', (p) => service.undoHeal({ batchId: p.batchId }));
define('answerQuestion', (p) => service.answerQuestion({ key: p.key, goalId: p.goalId, accept: !!p.accept }));
define('linkItem', (p) => service.linkItem({ key: p.key, goalId: p.goalId }));
define('unlinkItem', (p) => service.unlinkItem({ key: p.key, goalId: p.goalId }));
define('rescueGoal', (p) => service.rescueGoal({ goalId: p.goalId }));
define('createSuggestedEpic', (p) =>
  service.createSuggestedEpic({ goalId: p.goalId, suggestion: p.suggestion, projectKey: p.projectKey })
);
define('whatIf', (p) => service.whatIf({ dropGoalId: p.dropGoalId }));
define('getIssueContext', (p, ctx) =>
  service.getIssueContext({
    // The issue panel can omit the key: fall back to the Jira context it runs in.
    issueKey: p.issueKey || ctx.extension?.issue?.key,
    accountId: ctx.accountId,
  })
);
define('saveGoal', async (p) => ({ ok: true, goal: await service.saveGoal(p.goal || p) }));
define('deleteGoal', async (p) => {
  await service.deleteGoal(p.id);
  return { ok: true };
});
define('listGoals', () => service.listGoals());
define('getConfig', () => service.getConfig());
define('saveConfig', async (p) => ({ ok: true, config: await service.saveConfig(p) }));
define('seedDemo', (p) => service.seedDemo({ projectKey: p.projectKey, force: !!p.force }));
define('seedStatus', () => service.seedStatus());
define('listProjects', () => service.listProjects());

export const handler = resolver.getDefinitions();

/** Jira issue created/updated trigger. Runs as the app. */
export async function onIssueEvent(event) {
  try {
    return await service.onIssueEvent(event);
  } catch (err) {
    // Swallow so a single bad event never retries in a loop.
    console.error('Starmap onIssueEvent failed', event?.issue?.key, err);
    return { error: err.message };
  }
}

/** Scheduled trigger (daily): store today's alignment for the time-lapse. */
export async function dailySnapshot() {
  try {
    return await service.recordHistorySnapshot();
  } catch (err) {
    console.error('Starmap dailySnapshot failed', err);
    return { error: err.message };
  }
}
