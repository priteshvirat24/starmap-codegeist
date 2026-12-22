<div align="center">

# Starmap

**Every task, mapped to why it matters.**

An Atlassian Forge app for Jira that links work to goals, explains every link,
and shows which goals nobody is working on.

[![Demo video](https://img.shields.io/badge/Demo-YouTube%20(3%3A41)-red?logo=youtube)](https://youtu.be/HNUuIOCHqY8)
[![Devpost](https://img.shields.io/badge/Codegeist%202026-Devpost-003E54?logo=devpost)](https://devpost.com/software/starmap)
[![Built on Forge](https://img.shields.io/badge/Built%20on-Atlassian%20Forge-0052CC?logo=atlassian)](https://developer.atlassian.com/platform/forge/)
![Tests](https://img.shields.io/badge/tests-45%20passing-2E7D32)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<a href="https://youtu.be/HNUuIOCHqY8"><img src="submission/images/live-map-now-try.jpg" alt="Starmap on a live Jira site: goals with their linked work, a 'Not linked to a goal' tray, and the alignment score" width="860"></a>

<sub>Live Jira development site, sample company data. Click the image to watch the demo.</sub>

</div>

---

Goal and OKR apps show the goals people remember to link.
**Starmap links the work itself.** It reads goals from Teamwork Graph, matches every epic and issue to the goal it serves, writes down why, and asks a person when it isn't sure. Goals that no work serves stand out, and Starmap suggests what to build for them from real customer requests.

> **Key insight:** Teamwork Graph was built to show what is connected. Starmap uses it to find what is **not**.

## Contents
- [See it in 60 seconds](#see-it-in-60-seconds)
- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [Does it link the right things?](#does-it-link-the-right-things)
- [Atlassian platform used](#atlassian-platform-used)
- [Run it yourself](#run-it-yourself)
- [Limits](#limits)
- [Privacy](#privacy)

## See it in 60 seconds

1. Install Starmap with the link on the [Devpost page](https://devpost.com/software/starmap), or deploy it yourself ([below](#run-it-yourself)).
2. Open **Apps → Starmap** in Jira and click **Load demo data (1 click)**. It creates a sample company in a project you pick.
3. Follow the **Now try** bar: **Heal links** → open the goal marked **No work** → **Rescue** → **Create epic**.
4. Create any issue in that project. Within a few seconds it is linked to its goal, with a toast and an Undo.
5. Open **Activity** to see each Jira, Teamwork Graph and Forge call the app made, with IDs.

## What it does

| | |
|---|---|
| **Map** | Goals, the epics and issues that serve them, and a tray of work that serves no goal. One alignment score. |
| **Heal links** | Links stray work it is confident about, with a written reason for each link and one Undo per batch. In the demo: 60% → 89%, 14 links. |
| **Ask, don't guess** | Close calls become yes/no questions in a side panel. A wrong automatic link costs more trust than a question. |
| **Rescue a goal with no work** | Suggests features backed by counted Jira Service Management customer requests, a similar past epic and a suggested owner. **Create epic** puts the goal back on track. |
| **Live** | A Forge trigger links new issues as they are created; Forge Realtime updates every open map. |
| **Evidence** | An Activity log of each call (event, API, ID, state, time), a time-lapse of alignment over 90 days, and a what-if for dropping a goal. |
| **In Jira and Rovo** | A "Why this matters" issue panel, and a Rovo agent with 6 actions that are also exposed as Atlassian MCP tools. |

<table>
<tr>
<td width="50%"><img src="submission/video/live/07-live-link-toast-SHOP-102.jpg" alt="A new issue, SHOP-102, linked live to the 99.95% platform uptime goal at 91% with an Undo toast"><br><sub><b>Live link.</b> SHOP-102 was created and linked to its goal by the Forge trigger, with Undo.</sub></td>
<td width="50%"><img src="submission/video/live/05d-rescue-evidence.jpg" alt="Rescue cards for a goal with no work, showing customer request counts, a similar past epic and a suggested owner"><br><sub><b>Rescue.</b> Suggestions backed by request counts, a past epic and a suggested owner.</sub></td>
</tr>
<tr>
<td><img src="submission/video/live/08-activity-panel.jpg" alt="Activity log listing Forge trigger, Jira REST and Realtime calls with IDs"><br><sub><b>Activity.</b> Every call the app made, with its API and ID.</sub></td>
<td><img src="submission/video/live/11a-rovo-starmap-agent-answer.jpg" alt="The Starmap Rovo agent answering which goals have no one working on them"><br><sub><b>Rovo.</b> "Which goals have no one working on them?"</sub></td>
</tr>
</table>

<sub>All four are screenshots from a live Jira development site with sample data. The Rovo shot was taken before a wording change: the agent now says "no work" rather than "dark".</sub>

## How it works

```mermaid
flowchart LR
  TWG["Teamwork Graph: goals"] --> SVC["Starmap service"]
  JIRA["Jira REST: epics and issues"] --> SVC
  TRG["Forge trigger: issue created"] --> SVC
  SVC --> ENG["Engine: TF-IDF and sibling votes"]
  ENG -- confident --> LINK["Link with a reason"]
  ENG -- "close call" --> ASK["Ask a person"]
  ENG -- "no fit" --> LEAVE["Leave alone"]
  LINK --> RT["Forge Realtime"]
  RT --> UI["Map, issue panel, Rovo and MCP"]
```

- The engine ([`src/engine/`](src/engine/)) is plain JavaScript. It combines TF-IDF text similarity with "sibling votes": what the item's epic and neighbours already serve.
- It links automatically at 0.75 confidence or more, and only when the best goal beats the runner-up by 0.15. Between 0.4 and 0.75 it asks a person; below that it leaves the item alone. Items that are already done are never auto-linked.
- Links are stored as Jira issue properties, so they live in Jira, not in a separate database.
- The app makes no calls outside Atlassian.

## Does it link the right things?

From `npm run eval`, run on 22 Dec 2026. Raw results are in [`eval/results/`](eval/results/); the method is in [eval/README.md](eval/README.md).

The team wrote every case. They are synthetic Jira items, not customer data, scored against 7 goals. The fresh set was written blind, before any run, and not edited afterwards. The baseline links each item to the goal with the most shared words.

**Fresh set: 26 cases (18 should link, 8 should link to nothing)**

| | Starmap engine | Keyword-overlap baseline |
|---|---|---|
| Automatic links | 8 (7 right, **1 wrong**) | 23 (9 right, **14 wrong**) |
| Wrong links on items that serve no goal | **0 of 8** | 7 of 8 |
| Asked a person instead of guessing | 11 | never asks |
| Missed (left alone, but it had a goal) | 3 | 2 |
| Automatic or asked, pointing at the right goal | 12 of 19 | 9 of 23 |

Dev set, 42 cases (used while building, so it flatters the engine): 15 of 16 automatic links were right; the baseline got 19 of 37.

The engine links less often and asks more. That trade is deliberate.

**Known failures on the fresh set**
- F11: "same day" auto-linked a leaver-account task to the shipping goal.
- Three paraphrases with no shared words were missed.
- Four "no goal" items were asked about rather than left alone.

## Atlassian platform used

| Piece | Where |
|---|---|
| Jira global page (Custom UI, React, d3-force) | [`static/starmap/`](static/starmap/) |
| Jira issue panel (UI Kit) | [`src/frontend/panel.jsx`](src/frontend/panel.jsx) |
| Teamwork Graph: Atlassian Goals and goal links | [`src/data/twg.js`](src/data/twg.js), [`twg/`](twg/) |
| Forge triggers on issue created/updated | [`src/index.js`](src/index.js) → `onIssueEvent` |
| Forge Realtime (`publishGlobal` / `subscribeGlobal`) | [`src/service.js`](src/service.js), [`static/starmap/src/api.js`](static/starmap/src/api.js) |
| Forge KVS, Async events queue, scheduled trigger | [`src/data/goals.js`](src/data/goals.js), [`src/consumer.js`](src/consumer.js) |
| Rovo agent (6 actions), `rovo:mcp` tools, Rovo skill | [`manifest.yml`](manifest.yml), [`src/rovo.js`](src/rovo.js), [`rovo/`](rovo/), [`skills/`](skills/) |
| Jira issue properties (where links are stored) | [`src/data/jira.js`](src/data/jira.js) |

## Run it yourself

You need Node.js, the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) (after `forge login`) and a Jira Cloud site where you can install apps.

```bash
npm install
(cd static/starmap && npm install && npm run build)
forge register                 # once, into your own developer space
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net
```

Then open **Apps → Starmap** in Jira and click **Load demo data**.

| Command | What it does |
|---|---|
| `npm test` | Engine and Teamwork Graph tests (45) |
| `npm run eval` | Re-runs the evaluation above and writes `eval/results/` |
| `cd static/starmap && npm run dev` | The UI in mock mode, without Jira |

## Limits
- Matching is lexical (shared words plus structure), not semantic. Paraphrases with no shared words can be missed, which is why close calls are asked rather than linked.
- Up to 300 work items per scope load.
- Teamwork Graph needs a user context. Results are cached for 10 minutes, and background jobs reuse the last cached result.
- Not on the Atlassian Marketplace.

## Privacy
All data stays inside Atlassian: Jira issue properties and Forge storage on your site. Details in [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## License
[MIT](LICENSE)

---

<sub>Built solo for [Codegeist 2026](https://codegeist2026.devpost.com/) with help from Claude Code. Product notes and numbers: [HACKATHON.md](HACKATHON.md). Submission material: [submission/](submission/). The demo video's narration is AI-generated (ElevenLabs).</sub>
