# Starmap

**Every task, mapped to why it matters.** An Atlassian Forge app for Jira, built for Codegeist 2026.

Goal and OKR apps show the goals people remember to link. **Starmap links the work itself, explains every link, and tells you which goals nobody is working on.**

## What it does
- **Map:** goals, the epics and issues that serve them, and a tray of work that serves no goal. One alignment score.
- **Heal links:** links stray work it is confident about, with a written reason for each link and one Undo per batch. Close calls become yes/no questions.
- **Rescue a goal with no work:** suggests 2 or 3 features backed by counted Jira Service Management customer requests, a similar past epic and a suggested owner. **Create epic** lights the goal up again.
- **Live:** a Forge trigger links new issues as they are created, and Forge Realtime updates every open map.
- **Also included:**
  - time-lapse of alignment over 90 days;
  - what-if for dropping a goal;
  - a "Why this matters" issue panel;
  - a Rovo agent with 6 actions, exposed as Atlassian MCP tools too.

## Results
From `npm run eval`, run on 22 Dec 2026. Raw results are in `eval/results/`; the method is in [eval/README.md](eval/README.md).

The team wrote every case. They are synthetic Jira items, not customer data, scored against 7 goals. The fresh set was written blind, before any run, and not edited afterwards. The baseline links each item to the goal with the most shared words.

**Fresh set, 26 cases (18 should link, 8 should link to nothing)**

| | Starmap engine | Keyword-overlap baseline |
|---|---|---|
| Automatic links | 8 (7 right, **1 wrong**) | 23 (9 right, **14 wrong**) |
| Wrong links on items that serve no goal | **0 of 8** | 7 of 8 |
| Asked a person instead of guessing | 11 | never asks |
| Missed (left alone, but it had a goal) | 3 | 2 |
| Automatic or asked, pointing at the right goal | 12 of 19 | 9 of 23 |

Dev set, 42 cases (used while building, so it flatters the engine): 15 of 16 automatic links were right. The baseline got 19 of 37 right.

The engine links less often and asks more. That trade is deliberate, because a wrong automatic link costs more trust than a question.

Known failures on the fresh set:
- F11: "same day" auto-linked a leaver-account task to the shipping goal.
- Three paraphrases with no shared words were missed.
- Four "no goal" items were asked about rather than left alone.

## Atlassian platform used
| Piece | Where |
|---|---|
| Jira global page (Custom UI, React, d3-force) | `static/starmap/` |
| Jira issue panel (UI Kit) | `src/frontend/panel.jsx` |
| Teamwork Graph: Atlassian Goals and goal links | `src/data/twg.js`, `twg/` |
| Forge triggers on issue created/updated | `src/index.js` → `onIssueEvent` |
| Forge Realtime (`publishGlobal` / `subscribeGlobal`) | `src/service.js`, `static/starmap/src/api.js` |
| Forge KVS, Async events queue, scheduled trigger | `src/data/goals.js`, `src/consumer.js` |
| Rovo agent, 6 actions, `rovo:mcp` tools, Rovo skill | `manifest.yml`, `src/rovo.js`, `rovo/`, `skills/` |
| Jira issue properties (where links are stored) | `src/data/jira.js` |

The engine (`src/engine/`) is plain JavaScript with no external calls:
- TF-IDF text similarity, combined with sibling-vote structure;
- thresholds for linking, asking and leaving items alone.

The app makes no calls outside Atlassian.

## Run it
```bash
npm install && (cd static/starmap && npm install && npm run build)
forge register   # once, to your own developer space
forge deploy -e development && forge install -e development --product jira
npm test         # engine and Teamwork Graph tests
```
Then open **Apps → Starmap** in Jira. On a fresh site, use **Load demo data** to create a sample company in a project you pick.

Mock mode runs the UI without Jira: `cd static/starmap && npm run dev`.

## Limits
- Matching is lexical (shared words plus structure), not semantic. Paraphrases with no shared words can be missed, which is why close calls are asked rather than linked.
- Up to 300 work items per scope load.
- Teamwork Graph needs a user context, so background jobs reuse the last cached result.

Product notes and numbers: [HACKATHON.md](HACKATHON.md). Submission drafts: [submission/](submission/).
