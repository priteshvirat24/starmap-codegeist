# Claim check for submission/devpost.md (22 Dec 2026)

**Shown** = there is evidence a judge or we can point to: the live run on a real Jira site listed in HACKATHON.md ("Verified live", 22 Dec 2026), `eval/results/summary.json`, `npm test` (re-run today: 45 of 45 pass), or the code itself.
**Stated only** = true as far as we know and consistent with HACKATHON.md, but not shown live or measured.
**Contradicted** = conflicts with HACKATHON.md, the code or the results. Every one found is listed with its fix.

## Shown

| Claim | Evidence |
|---|---|
| Sample company: 4 goals, 9 epics, 52 issues, 40 customer requests | HACKATHON.md Numbers; `src/data/demoUniverse.js` |
| Before heal: 60%, one goal with No work, one At risk | HACKATHON.md Numbers |
| Heal: 14 automatic links, 3 questions, 3 left alone; 60% → 89% | HACKATHON.md Numbers; verified live |
| "+29 since heal" chip | `App.jsx` DeltaChip "since heal"; 89 − 60 = 29 |
| Status lozenges On track / At risk / No work | `static/starmap/src/model.js` STATE_LABEL |
| Owner avatar, "Not linked to a goal" tray, Questions side panel, Heal links button | `GoalPanel.jsx`, `StarCanvas.jsx`, `QuestionsTray.jsx`, `App.jsx` |
| One Undo per heal batch | `App.jsx` undoBatch; verified live list includes heal |
| Rescue cards: Refund status 11, Order tracking 8, Return label 6 | HACKATHON.md Numbers |
| Create epic turns the goal from No work to On track | Verified live ("Rescue to Create epic to the goal lighting up"); toast "is on track again" in `App.jsx` |
| New issue auto-links in about 5 seconds with a toast | Verified live |
| Close call held back as a question | Verified live |
| 17 real Atlassian Goals loaded through Teamwork Graph | Verified live |
| Rovo agent answered on real data; issue panel works | Verified live |
| Done items are not auto-linked | `src/engine/align.js` DONE set / isActive |
| A rejected goal is not suggested again for that item | `src/service.js` rejectedGoalIds filter |
| Thresholds 0.75 / 0.40 and a margin rule | `src/engine/align.js` (MIN_MARGIN = 0.15) |
| Confidence curve that does not reach certainty from text alone | `textConfidence` with TEXT_CAP in `align.js` |
| Suggested owner = person who resolved most matching requests | `src/engine/suggest.js` |
| Feature names from the most common adjacent word pair | `src/engine/suggest.js` |
| Trigger acts only on create or summary/description/status changes; skips linked items | `src/service.js` isRelevantEvent, onIssueEvent |
| Links stored in Jira issue property `starmap` | `src/data/jira.js`, `src/service.js` |
| API names in the build table (PUT issue property, POST issue, `atlassianUserGoalsAndProjects`, `publishGlobal`) | `src/service.js` trace labels |
| Forge modules listed (global page, issue panel, triggers, queue, Rovo agent, 6 actions, skill, `rovo:mcp`) | `manifest.yml` |
| Engine makes no external calls; no ML libraries | `src/engine/` is plain JS; manifest has no egress |
| All fresh-set and dev-set eval numbers, and the three known failures | `eval/results/summary.json`, `eval/README.md` (numbers match HACKATHON.md) |
| Fresh set written blind and not edited | SHA-256 recorded in `eval/results/fresh.json` (per `eval/README.md`) |
| 45 of 45 tests pass | `npm test`, re-run 22 Dec 2026 |
| Up to 300 work items per scope | HACKATHON.md Limits |

## Stated only

| Claim | Note |
|---|---|
| Maya's story (200-person store, 140 issues, five weeks) | Illustrative persona; labelled as such on the page and in the video |
| Activity log lists each Atlassian call with real IDs | Built (`Activity.jsx`, service traces) but not in the 22 Dec live-verified list. Confirm on the production install before recording |
| "Now try" guided bar | Built (`NowTry.jsx`) but not in the live-verified list. Confirm on the production install |
| Time-lapse area chart over 90 days, what-if preview | In code (`TimeLapse.jsx`, `GoalPanel.jsx`); not in the live-verified list |
| MCP tools callable from an MCP client | Declared in `manifest.yml`; no live MCP call recorded |
| Load demo data takes about a minute | Not timed in HACKATHON.md |
| Live link reaches every open map | Realtime `publishGlobal` is used; only one open map was verified |
| Same answer from map, panel, Rovo and MCP | Architecture (one service module); not compared side by side |
| What we learned / What's next | Opinions and plans |

## Contradicted (all fixed)

| Was | Problem | Fix |
|---|---|---|
| Night sky, big stars, goals "go dark", "Heal the sky", "Rescue a dark goal" | UI was redesigned to a light Jira-native map; labels are "Heal links" and "No work" | Rewritten throughout; night-sky imagery removed |
| HBR statistic on middle managers naming priorities | Marked [verify]. We tried hbr.org on 22 Dec 2026; the page we could reach did not contain the figure | Removed |
| "Looked through about 166 public Codegeist repos" | No evidence in the repo | Removed |
| Marketplace bonus prize entered | Not published | Marked "not entered"; optional item in checklist.md |
| Teamwork Graph listed as "What's next" / "keep only if shipped" | It shipped and was verified live (17 goals) | Moved into What it does / How we built it / bonus prizes |
| Trigger "ignores events caused by the app itself" (old draft) | The code filters by event type and changed fields, and skips already-linked items; it does not check who caused the event | Reworded to match the code |
| "A human answer always wins over an automatic one" (old draft) | Not enforced as stated | Replaced with the rejected-goal rule the code enforces |
| "Requires Jira Service Management" (old test steps) | The demo's customer requests are issues labelled `customer-request`; JSM projects are also read but not required | Removed the JSM requirement from the test steps |
| Video hook showing a "140 open issues" screen | Demo data has 52 issues | Shot now uses the demo list with an "Illustrative story. Sample data." label |
