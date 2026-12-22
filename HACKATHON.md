# Starmap: the source of truth for the Codegeist 2026 entry

Every name, line and number in the README, Devpost page and video comes from this file. Update it first.

## Hackathon
- Codegeist 2026 (Atlassian Forge). Judged equally on technical implementation, design, impact, innovation and presentation.
- Category: **Apps for Business Teams**.
- Bonus prizes: Rovo agent, Atlassian MCP (`rovo:mcp`), Teamwork Graph, Marketplace (only if published).
- Judges install the app from a link onto their own site and watch a video under 5 minutes.

## User and moment (illustrative persona, not a real customer)
Maya runs product at a 200-person online store. On Monday her CEO asks: "Who is working on the support goal?" She opens Jira. 140 open issues, none of them linked to a goal. The honest answer is "nobody, for five weeks", and nobody noticed.

## Contrast line
Goal and OKR apps show the goals people remember to link. **Starmap links the work itself, explains every link, and tells you which goals nobody is working on.**

## Core moment
1. **Trigger:** open Starmap, or create any Jira issue.
2. **Decision:** the engine scores each unlinked item against every goal: shared words (TF-IDF), plus how its siblings in the same epic are linked. Confident means link it. Close means ask a person. Weak means leave it.
3. **Sponsor action:** goals come from **Teamwork Graph** (Atlassian Goals) plus app goals. The link is written to a Jira issue property. A Forge trigger handles new issues, and Forge Realtime pushes the update to every open map.
4. **Visible result:** the dot slides from "Not linked to a goal" to its goal. Alignment goes from 60% to 89%. There is one Undo for the whole batch.

## Second use (same mechanism)
For a goal with no active work, the same text matching runs over Jira Service Management customer requests and past epics. It suggests 2 or 3 features, each with request counts, customer organisations, a similar past epic and a suggested owner. "Create epic" lights the goal up again.

## Key insight
Teamwork Graph was built to answer "what is connected to what". **We use it to find what is *not* connected: work that serves no goal, and goals that no work serves.**

## Normal case
Work that is already linked is left alone. Items that are done are never auto-linked. Close calls become a yes/no question rather than a guess. Every automatic link can be undone.

## Lookalike test
Assume ten teams build "goals on a graph". What Starmap shows that they won't:
- a **measured linking accuracy on held-out cases, with false links reported** (see Results);
- a written reason on every link ("Shares 'uptime', 'outage' with this goal"), plus Undo;
- rescue suggestions **backed by counted customer requests**, not by generated text;
- the same engine running live, through a Forge trigger, a Rovo agent and MCP tools.

## Spotlight and background
- **Spotlight:** Heal links, then Rescue the goal with no work, then Create epic, then watch the goal light up, then create an issue and watch it link itself.
- **Background (one mention each):** what-if, time-lapse, "Why this matters" issue panel, Rovo agent and MCP, scope control.

## Numbers (demo universe, "Lumen" sample company; sample data, labelled as such)
- 4 goals, 9 epics, 52 issues, 40 customer requests.
- Before heal: alignment 60%, 1 goal with no work, 1 at risk.
- Heal: 14 automatic links, 3 questions, 3 left alone. Alignment 60% to 89%.
- Rescue cards: Refund status (11 requests), Order tracking (8), Return label (6).
- Tests: 45 of 45 passing (`npm test`).

## Results (engine evaluation)
From `npm run eval`, run on 22 Dec 2026. The raw results are in `eval/results/`.
- The team wrote every case. They are synthetic Jira items scored against 7 goals.
- The fresh set was written blind, before any run, and not edited afterwards.

**Headline: fresh set, 26 cases (18 should link, 8 should link to nothing)**

| | Starmap engine | Keyword-overlap baseline |
|---|---|---|
| Automatic links | 8 (7 right, **1 wrong**) | 23 (9 right, **14 wrong**) |
| Wrong links on items that serve no goal | **0 of 8** | 7 of 8 |
| Asked a person instead of guessing | 11 | never asks |
| Missed (left alone, but it had a goal) | 3 | 2 |
| Automatic or asked, pointing at the right goal | 12 of 19 | 9 of 23 |

**Dev set, 42 cases** (used while building, so it flatters the engine): 15 of 16 automatic links were right. The baseline got 19 of 37 right.

**Say plainly:** the engine links less often and asks more. That trade is deliberate, because a wrong automatic link costs more trust than a question.

**Known failures on the fresh set:**
- F11: "same day" auto-linked a leaver-account task to the shipping goal.
- Three paraphrases with no shared words were missed.
- Four "no goal" items were asked about rather than left alone.

## Verified live on a real Jira site (22 Dec 2026, development environment)
Heal (60 to 89), Rescue to Create epic to the goal lighting up, a new issue auto-linked within about 5 seconds with a toast, a close call held back as a question, the issue panel, the Rovo agent answering on real data, and 17 real Atlassian Goals loaded through Teamwork Graph.

## Limits (say these plainly)
- Matching is lexical (shared words plus structure), not semantic. Paraphrases with no shared words can be missed. That is why close calls are asked, not linked.
- Up to 300 work items per scope load.
- Teamwork Graph needs a user context, so background jobs use the last cached result.
