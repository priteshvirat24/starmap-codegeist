# Starmap build contract (read before editing anything)

Starmap is a Forge app (Codegeist 2026) that maps every Jira work item to the company goal it serves,
heals missing links itself, and rescues goals with no work by suggesting evidence-backed features.
Tagline: "Every task, mapped to why it matters."

App id: ari:cloud:ecosystem::app/24304449-cbd2-4c18-9fc1-48546379188c. Runtime nodejs26.x.
Dev site: https://one-atlas-y6n8e.atlassian.net (Jira, JSM, Confluence, Rovo).
Root: this folder. Node 22 locally; engine/tests are plain ESM `.js` (Node auto-detects ESM; do not add "type":"module").

## File ownership (one writer per file; do not edit files you don't own)

| Owner | Files |
|---|---|
| Orchestrator | `manifest.yml`, `package.json` (root), `CONTRACT.md`, `README.md` |
| Engine | `src/engine/*` (already written: text.js, align.js, suggest.js), `test/*`, `src/data/demoUniverse.js` |
| Backend | `src/data/jira.js`, `src/data/goals.js`, `src/data/seed.js`, `src/service.js`, `src/index.js`, `src/consumer.js`, `src/trigger.js` |
| Star map UI | `static/starmap/**` (its own package.json, Vite build to `static/starmap/build`) |
| Panel + Rovo | `src/frontend/panel.jsx`, `src/rovo.js`, `rovo/prompt.md`, `skills/starmap-goal-fit/SKILL.md` |

## Engine API (src/engine, already exists — import, don't rewrite)

```js
import { analyze, applyLinks, effectiveGoals, isActive, AUTO_THRESHOLD, ASK_THRESHOLD } from './engine/align.js';
import { rescueDarkGoal } from './engine/suggest.js';
analyze(data, { now }) -> { score /*0-100*/, goals:[{...goal, workCount, activeCount, lastTouched, state:'lit'|'atRisk'|'dark'}],
  items:[{ key, type:'epic'|'issue', summary, active, goalIds, via:'direct'|'epic'|null, epicKey?,
           suggestion: null | { goalId, goalName, confidence /*0-1*/, reasons:[string], action:'auto'|'ask'|'none', alternatives } }],
  strays, autoFixes, questions, darkGoals, atRiskGoals, goalById /*Map: strip before returning to UI*/ }
applyLinks(data, [{ key, goalId }]) -> new data (pure; for previews / what-if)
rescueDarkGoal(goal, data) -> { goalId, goalName, suggestions:[{ title, evidenceCount, evidenceKeys, topOrgs:[{org,count}],
  similarPastEpic:{key,summary,outcome}|null, suggestedOwner, reasons:[string] }] }
```

Engine input `data`:
```
goals:    [{ id, name, description, status, owner, targetDate, source:'starmap'|'atlassian' }]
epics:    [{ key, summary, description, goalIds:[], status, updated, outcome? }]
issues:   [{ key, summary, description, epicKey, goalIds:[], status, assignee, updated }]
requests: [{ key, summary, description, org, status, created, resolvedBy }]
```

## Storage

- Goals: Forge KVS key `goal:<id>` -> goal object above. Atlassian Goals may later be imported read-only via Teamwork Graph (source:'atlassian').
- Links live ON the Jira work item as issue property `starmap`:
  `{ goalIds:[string], linkedBy:'auto'|'human'|'seed', confidence:number|null, reasons:[string], at: ISO, outcome?: string }`
  (epics may carry `outcome` for "similar past epic" evidence).
- Heal batches for Undo: KVS `heal:<batchId>` -> `{ at, items:[{ key, prevGoalIds:[], newGoalIds:[] }] }`; `heal:last` -> batchId.
- History for time-lapse: KVS `history` -> `[{ date:'YYYY-MM-DD', score, goals:{ [goalId]: 'lit'|'atRisk'|'dark' } }]` (max 120 entries).
- Config: KVS `config` -> `{ projectKeys:[string] | null }` (null = all projects the user can see, newest 300 items).
- Seed job status: KVS `seed:status` -> `{ state:'idle'|'running'|'done'|'error', step, done, total, projectKey, error? }`.

## Jira conventions

- Epics: issuetype hierarchy level 1 (issuetype name "Epic"). Children use the `parent` field.
- Customer requests (evidence): any issue in a service_desk project OR labelled `customer-request`.
  Org from label `org-<name>` (e.g. `org-acme` -> "Acme") or JSM organization if present. resolvedBy = assignee display name of resolved requests.
- Search: `POST /rest/api/3/search/jql` with `fields` + `properties:['starmap']`, paginate with `nextPageToken`.
- Property write: `PUT /rest/api/3/issue/{key}/properties/starmap`.
- Resolvers (called from UI) use `api.asUser()`. Triggers / queue consumers use `api.asApp()`.

## Resolver API (src/index.js `handler`, invoked from both UIs with @forge/bridge `invoke`)

| name | payload | returns |
|---|---|---|
| `getStarmap` | `{}` | `{ analysis, data, goals, history, config, siteUrl }` (analysis = engine output minus goalById) |
| `heal` | `{ keys?: string[] }` (default: all autoFixes) | `{ batchId, applied:[{key, goalId, goalName, confidence, reasons}], scoreBefore, scoreAfter }` |
| `undoHeal` | `{ batchId? }` (default last) | `{ restored: number }` |
| `answerQuestion` | `{ key, goalId, accept:boolean }` | `{ ok:true }` (accept -> property linkedBy:'human') |
| `linkItem` | `{ key, goalId }` / `unlinkItem` `{ key, goalId }` | `{ ok:true }` |
| `rescueGoal` | `{ goalId }` | rescueDarkGoal result |
| `createSuggestedEpic` | `{ goalId, suggestion, projectKey }` | `{ key }` (creates Epic, links evidence in description, sets property) |
| `whatIf` | `{ dropGoalId }` | `{ orphanedItems:[key], orphanedPeople:[name], unansweredRequests:[key], scoreAfter }` |
| `getIssueContext` | `{ issueKey }` | `{ item, goal|null, via, epic|null, suggestion|null, goalWork:{active,total}, waitingRequests:number, myImpact:{ goalsMoved:number, ticketsThisMonth:number } }` |
| `saveGoal` / `deleteGoal` | goal / `{ id }` | `{ ok:true }` |
| `seedDemo` | `{ projectKey }` | `{ started:true }` (pushes to queue `seed-queue`) |
| `seedStatus` | `{}` | seed:status |
| `listProjects` | `{}` | `[{ key, name, type }]` |

Every resolver returns `{ error: { message } }` instead of throwing, so UIs can show a message, never a blank screen.

## Live updates (Forge Realtime, GA)

Trigger `avi:jira:created:issue` / `avi:jira:updated:issue` -> service recomputes that item; if suggestion is `auto`
it writes the property (linkedBy:'auto') — "live new star". Then `publishGlobal('starmap-events', { type:'star', key, summary, goalId, goalName, confidence, action })`.
Seeder publishes `{ type:'seed', ...status }`. Heal publishes `{ type:'heal', batchId }`.
UI subscribes with the global subscribe API from `@forge/bridge` realtime (check current docs for exact name).
Guard against trigger loops: ignore events caused by the app itself (`filter.ignoreSelf: true` in manifest) and property-only updates.

## Rovo (src/rovo.js) — actions are thin wrappers over src/service.js

Export one async function per action, named exactly: `getAlignment`, `checkGoalFit`, `findDarkGoals`, `suggestFeatures`,
`explainIssue`, `healAlignment`. Inputs: checkGoalFit/explainIssue `{ issueKey }`, suggestFeatures `{ goal }` (name or id).
Return concise JSON (< 20 KB) with human-readable fields. These actions are also exposed as `rovo:mcp` tools.

## Service module (src/service.js) — single source of truth, used by resolvers, Rovo actions, triggers

```js
export async function loadData({ asApp=false }={})       // -> engine data
export async function getStarmap()                        // resolver payload
export async function heal({ keys, actor='auto' }={})
export async function undoHeal({ batchId }={})
export async function setLink({ key, goalIds, linkedBy, confidence, reasons, asApp })
export async function answerQuestion({ key, goalId, accept })
export async function rescueGoal({ goalId })
export async function createSuggestedEpic({ goalId, suggestion, projectKey })
export async function whatIf({ dropGoalId })
export async function getIssueContext({ issueKey, accountId })
export async function onIssueEvent(event)                 // trigger path, asApp
export async function recordHistorySnapshot()             // scheduled daily
export async function listGoals() / saveGoal(goal) / deleteGoal(id)
```

## Manifest handler names (orchestrator wires these; owners must export them)

- `src/index.js`: `handler` (resolver), `onIssueEvent`, `dailySnapshot`, and re-export everything from `./rovo.js`.
- `src/consumer.js`: `handler` (seed-queue consumer).
- `src/frontend/panel.jsx`: UI Kit issue panel (resource `panel`).
- `static/starmap/build`: Custom UI global page (resource `starmap`).

## Quality bar

Hackathon judges install this on their own site and test it. Every path must work on real data, not just the demo.
Handle empty states (no goals yet -> "Create your first goal" + "Load demo universe"), errors (show message, never blank),
and partial permissions. Explain every automatic action (reasons + Undo). No external network egress; bundle all UI libraries.
