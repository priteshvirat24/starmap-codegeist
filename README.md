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
