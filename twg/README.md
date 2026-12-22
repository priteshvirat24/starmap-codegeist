# Teamwork Graph (Atlassian Goals) for Starmap

Starmap reads the goals a company already keeps in Atlassian Home, and the
"Contributes to goal" links people already made on Jira work items, through the
Teamwork Graph (TWG) API. Code: `src/data/twg.js` (`loadAtlassianGoals`).
Checked against developer.atlassian.com on 2026-12-22. TWG is in Forge **Preview**.

## How it works (two tiers)

| Tier | Needs registration? | Returns |
|---|---|---|
| 1. Persisted Cypher (`queries/*.cypher`) via `customQuery` | Yes, once per app (below) | Every goal the user can see + every work item -> goal link |
| 2. Curated fields `atlassianUserGoalsAndProjects`, `jiraWorkItemGoals` | No | Goals the user owns, contributes to, follows or viewed; links for the work items passed in |

Both tiers read each goal's status from its latest update with the curated
field `atlassianGoalUpdates` (status is not a field on `AtlassianGoal`), batched
10 goals per request with GraphQL aliases. If tier 1 is not set up, or returns
`QUERY_NOT_FOUND`, Starmap falls back to tier 2 automatically. So **registration
is optional, but it is what makes "all company goals" show up.**

## 1. Manifest scopes (orchestrator adds these to `manifest.yml`)

```yaml
permissions:
  scopes:
    - read:graph:goal:atlassian          # AtlassianGoal
    - read:graph:goal-update:atlassian   # AtlassianGoalUpdate (status, score, target date)
    - read:graph:issue:jira              # JiraWorkItem (contributes-to links)
    - read:graph:user:atlassian          # AtlassianUser (goal owner, curated user-start fields)
```

Adding scopes is a major version: `forge deploy` then `forge install --upgrade`
on the site, and the admin must accept. A missing scope gives **empty results,
not an error**. Scope changes take about a minute to apply.

## 2. Validate in the Query Builder (browser, you)

1. Open https://teamwork-graph.atlassian.com/query-builder signed in as a site
   user who can see some goals. Pick the site `one-atlas-y6n8e.atlassian.net`
   in the right-hand panel.
2. Paste `queries/starmap_goals.cypher`, run it, check goals come back.
3. Paste `queries/starmap_goalWork.cypher`, run it, check rows of `goal` +
   `items`. You need at least one Jira epic with a goal in its "Goals" field
   (Jira: open the epic -> Goals -> add a goal) to see a row.
4. If the builder rejects the unanchored `MATCH (goal:AtlassianGoal)` scan, tell
   the developer; tier 2 still works and we can anchor the query on the user.

## 3. Register both queries against the Starmap app (browser, you)

You must be a contributor on the app. In the Query Builder use **Saved
queries** -> submit for the app `ari:cloud:ecosystem::app/24304449-cbd2-4c18-9fc1-48546379188c`.
Name them `starmap_goals` and `starmap_goalWork`.

REST alternative, from the browser DevTools console on
`https://one-atlas-y6n8e.atlassian.net` (logged-in session; API tokens are
reported not to work):

```js
for (const [name, cypher] of [
  ['starmap_goals', 'MATCH (goal:AtlassianGoal)\nRETURN goal'],
  ['starmap_goalWork', 'MATCH (item:JiraWorkItem)-[:jira_work_item_contributes_to_atlassian_goal]->(goal:AtlassianGoal)\nRETURN goal, collect(DISTINCT item) AS items'],
]) {
  const r = await fetch('/gateway/api/twg/cypher-queries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ appId: 'ari:cloud:ecosystem::app/24304449-cbd2-4c18-9fc1-48546379188c', name, cypher }),
  });
  console.log(name, r.status, await r.json()); // 201 (new) or 200 (same text already registered)
}
```

Each response has a `queryKey` (a UUID). Copy both.

## 4. Give the keys to the app

Either (preferred, no code change):

```bash
forge variables set STARMAP_TWG_GOALS_KEY <goals queryKey>
forge variables set STARMAP_TWG_GOALWORK_KEY <goalWork queryKey>
forge deploy
```

or paste them into `QUERY_KEYS` in `src/data/twg.js`. Wait about a minute after
registering before the first call (`QUERY_NOT_FOUND` until then).

## Facts this relies on

- Call: `api.asUser().requestTeamworkGraph(query, variables, operationName)`
  (`@forge/api` >= 8.4). No `asApp` variant: call only from resolvers / Rovo
  actions, never from triggers or the queue consumer.
- Persisted run: `customQuery(queryKey: String!, queryParams: CypherRequestParams, first <= 25, after)`;
  results in `edges[].node.columns[] { key, value }`, value is
  `CypherQueryResultNode { id data }` or `CypherQueryResultListNode { nodes { id data } }`.
- Operation names must be `company_operation` (company >= 3 chars, operation >= 4).
  Starmap uses `starmap_goals`, `starmap_goalWork`, `starmap_userGoals`,
  `starmap_goalUpdates`, `starmap_workItemGoals`.
- Errors come back as HTTP 200 with `data.<field> = null` and `errors[].extensions.code`
  (`QUERY_NOT_FOUND`, `QUERY_NOT_ACTIVE`, `NOT_OWNER`, `FEATURE_UNAVAILABLE`, ...).
- Goal fields: `id` (ARI), `key`, `name`, `description`, `url`, `archived`,
  `dueDateStartedAt`, `dueDateEndedAt`, `owner { ... on AtlassianUser { name } }`, `parentGoalId`.
  Status: `AtlassianGoalUpdate.newState` = `ON_TRACK | AT_RISK | OFF_TRACK | DONE | CANCELLED | PAUSED | PENDING | ARCHIVED`.
- Relationships: `jira_work_item_contributes_to_atlassian_goal` (JiraWorkItem -> AtlassianGoal),
  `atlassian_goal_has_atlassian_goal_update`, `atlassian_project_contributes_to_atlassian_goal`
  (Atlassian Home project, not Jira project).

Sources: developer.atlassian.com/platform/teamwork-graph/ (persisted-cypher-queries,
curated-queries, scopes, api-reference/object-types/AtlassianGoal, AtlassianGoalUpdate,
relationship-types/jira-work-item-contributes-to-atlassian-goal) and
developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/.
