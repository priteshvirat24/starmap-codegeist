# Starmap

**Every task, mapped to why it matters.**

Category: Apps for Business Teams
Bonus prizes entered: Rovo agents, Atlassian MCP (rovo:mcp), Teamwork Graph, Marketplace

> Notes for us before submitting (delete this block):
> - Replace `[INSTALL LINK]`, `[VIDEO LINK]` and `[REPO LINK]`.
> - The HBR figure in Inspiration is marked [verify]. Open the source and confirm the number and wording, or delete the sentence. Do not add other numbers we cannot cite.
> - Demo numbers below (60% to 89%, 14 links, 3 questions, 4 goals, 9 epics, 52 issues, 40 requests) come from running `src/engine` on `src/data/demoUniverse.js` on 22 Dec 2026. Re-run before submitting if the demo data changes.
> - Only claim Teamwork Graph and Marketplace in the final text if they actually shipped. The wording below says what to cut.

---

## Inspiration

Every company has goals. Every company has a Jira full of work. Very few can tell you which work serves which goal.

We kept seeing the same thing in teams we worked with. Leadership sets four or five goals for the quarter. A few weeks later an incident pulls everyone onto firefighting, the work keeps shipping, but nobody links it to anything. By the time someone asks "who is working on the support goal?", the honest answer is "nobody, for about a month".

This is a known problem. Harvard Business Review's "Why Strategy Execution Unravels, and What to Do About It" (Sull, Homkes and Sull, March 2015) reported that only about half of the middle managers they surveyed could name even one of their company's top five priorities. [verify: check the exact figure and wording in the article before submitting]

The OKR and goal apps we found on the Atlassian Marketplace all ask people to link work to goals by hand. That is the step that gets skipped when teams are busy, which is exactly when it matters. We also looked through about 166 public Codegeist 2026 repositories and did not find any that tackle goal or strategy alignment.

So we wanted something that does the linking itself, explains every link, and tells you loudly when a goal has gone dark.

## What it does

Starmap turns your Jira site into a night sky.

- **Goals are big stars. Work items are small stars. Links are constellation lines.** A goal with active work glows. A goal whose work has gone stale dims and turns amber. A goal with no active work at all goes dark.
- **Alignment score.** The share of active work items that serve a goal, shown front and centre.
- **Heal the sky.** Starmap finds stray work (items that serve no goal) and links the ones it is sure about. Each link comes with its reasons, for example *Shares "incident", "failover", "outage" with this goal* and *2 of 2 issues in this epic already serve this goal*. One click undoes the whole batch. Close calls are never auto-linked: they become a yes/no question ("Does *Wallet payments in the iOS app* serve *Grow mobile conversion*?").
- **Rescue a dark goal.** For a goal nobody is working on, Starmap reads your Jira Service Management customer requests and suggests two or three features, each with evidence: how many requests mention it, which customer organisations raised it, a similar past epic and what it achieved, and the person who resolved the most of those requests as a suggested owner. Click **Create epic** and the epic is created, linked to the goal and to the evidence, and the dark star lights up.
- **Live stars.** Create an issue in Jira and it appears on the map within seconds, snapping to its goal if Starmap is confident (Forge triggers + Forge Realtime).
- **Time-lapse.** A slider replays the last 90 days of alignment, so you can see the week the sky went dark.
- **What-if.** Preview dropping a goal: which work would be orphaned, which people lose their "why", which customer requests go unanswered, and what the score becomes. Nothing is written.
- **"Why this matters" panel** on every work item: the chain from the issue to its epic to the goal, how the goal is doing, how many customer requests are waiting on it, and your own impact this month. If the item has no goal, the panel suggests one with a one-click accept.
- **Rovo agent "Starmap"** with six actions: get alignment, check goal fit, find dark goals, suggest features, explain issue and heal alignment. The same six are exposed as **Atlassian MCP tools** (`rovo:mcp`), so any MCP client connected to Atlassian can use them, plus a **Rovo skill** (`starmap-goal-fit`) that teaches the agent how to judge goal fit.

## How we built it

- **Forge, end to end.** A Custom UI global page (the star map), a UI Kit issue panel, a resolver shared by both, a product trigger on issue created/updated, a scheduled trigger for the daily history snapshot, and an async queue consumer for the "Load demo universe" job.
- **An explainable engine that runs on the platform.** No external LLM calls and no network egress. Matching uses TF-IDF with cosine similarity between each work item and each goal, keeping the shared terms so every match can say *why*. That text signal is combined with a structural vote: what do the item's sibling issues, or its epic's children, already serve? A goal also learns vocabulary from epics already linked to it, so each accepted link improves the next suggestion. Thresholds are explicit: 0.75 or more with a clear margin over the runner-up is linked automatically, 0.40 to 0.75 becomes a question, anything lower is left alone.
- **Rescue** clusters matching customer requests by their strongest term that is not already in the goal, titles each cluster from its most common word pair, finds the closest finished epic (and its recorded outcome), and picks the person who resolved the most requests in the cluster.
- **Data lives where Jira users can see it.** Each link is a Jira issue property (`starmap`) holding goal ids, who linked it (auto, human or seed), confidence, reasons and time. That means links are searchable in JQL and travel with the issue. Heal batches are kept in Forge storage (KVS) so Undo restores exactly what was there before. History for the time-lapse is a small daily snapshot in KVS.
- **Live updates** use Forge Realtime: the trigger recomputes only the changed item and publishes a `star` event; the open map animates the new star into place. The trigger ignores events caused by the app itself so links never loop.
- **One service module** is the single source of truth. Resolvers, Rovo actions, MCP tools and triggers are thin wrappers over it, so the UI, the agent and the MCP tools always give the same answer.
- **No egress, no external services.** Because everything runs inside Forge with Atlassian-hosted storage, the app is a candidate for the Runs on Atlassian programme.

## Challenges we ran into

- **Making confidence honest.** Raw cosine scores between a one-line ticket and a paragraph-long goal are small and hard to read. We mapped them through a saturating curve that never reaches certainty from text alone, then combined it with the structural vote. We also added a margin rule: if the top two goals are close, Starmap asks instead of guessing.
- **Not fighting the user.** An auto-linker that writes to Jira has to be easy to reverse. Every heal is a batch with one-click Undo, every link stores its reasons, and a human answer always wins over an automatic one.
- **Trigger loops.** Writing an issue property fires an update event. We filter out self-caused events and property-only changes so a live star is written once.
- **Readable feature titles without an LLM.** Clustering customer requests is easy; naming the cluster in words a product manager would use is not. Using the most common adjacent word pair across a cluster gave titles like "Refund status" without any model calls.
- **A demo that tells a true story.** We built a fictional company (Lumen Commerce) whose alignment slipped after an incident sprint, so judges can see the problem, heal it, and rescue the dark goal in a few minutes, on their own site.

## Accomplishments that we're proud of

- On the demo universe (4 goals, 9 epics, 52 issues, 40 customer requests), one click on **Heal the sky** links 14 stray items and moves alignment from 60% to 89%, with three close calls left as questions for a human. Every one of those links can be explained and undone.
- The rescue for the dark support goal returns three features, each from real request clusters: **Refund status** (11 customer requests, 5 from Acme Retail, similar past epic EP-6 that cut refund tickets 18%, owner Rosa Jimenez), **Order tracking** (8 requests, 4 from Bluebird Outfitters, past epic EP-7 that cut "where is my order" tickets 22%, owner Ben Carter) and **Return label** (6 requests, 3 from Harbor & Pine, owner Rosa Jimenez). All of that comes from data already in Jira and JSM.
- The same logic answers the star map, the issue panel, the Rovo agent and the MCP tools. Ask Rovo "Which goals have no one working on them?" and you get the same answer the sky shows.
- Zero network egress and no external AI calls, yet every decision comes with a reason a person can check.

## What we learned

- People trust automation that shows its work. "Linked because 2 of 2 sibling issues already serve this goal" lands better than a bare confidence score.
- Simple, explainable methods go a long way when the data is structured. Epic hierarchy and sibling links carry as much signal as the text.
- Issue properties are an underused part of Jira: storing links there made them searchable and portable without a separate database.
- Rovo actions and MCP tools are close to free once the logic sits in one service module.

## What's next

- Import Atlassian Goals through Teamwork Graph so Starmap uses the goals a company already maintains, read-only, instead of its own list. *(If this ships before the deadline, move it to "What it does" and keep the Teamwork Graph row in the table below. If not, keep it here and drop that row.)*
- Confluence: show which goal a page or project plan supports.
- Weekly digest for goal owners: what lit up, what went dark, and the top rescue suggestion.
- Per-team views and a portfolio view across projects.
- Marketplace listing with a free tier. *(Update this line if the listing is already live.)*

## Built with

Atlassian Forge, Forge Custom UI, Forge UI Kit, Forge resolvers, Forge product triggers, Forge scheduled triggers, Forge async events (queue), Forge Realtime, Forge storage (KVS), Jira Cloud REST API v3 (JQL search, issue properties), Jira Service Management, Rovo agents, Rovo actions, Rovo skills, Atlassian MCP (`rovo:mcp`), React, Vite, JavaScript (Node.js), TF-IDF / cosine similarity (written from scratch, no ML libraries)

---

## How to test (for judges)

About 5 minutes. You need a Jira Cloud site with Jira Service Management and Rovo enabled, and permission to create a project.

1. **Install.** Open [INSTALL LINK] and install Starmap on your site. Accept the scopes (read/write Jira work, read users, app storage).
2. **Open it.** In Jira, go to **Apps → Starmap**. On a fresh site you will see an empty sky with two buttons: **Create your first goal** and **Load demo universe**.
3. **Load the demo.** Click **Load demo universe**, pick or create a project, and wait for the progress bar (about a minute). It creates a fictional company with 4 goals, 9 epics, 52 issues and 40 customer requests, plus 90 days of history. Nothing outside that project is touched.
4. **Read the sky.** Alignment is about 60%. Three goals glow; **Reduce support load 30%** is dark, and **Grow mobile conversion** is amber (its work has stalled). Drag the **time-lapse** slider back to see alignment drop after the incident sprint.
5. **Heal the sky.** Click **Heal the sky**. Watch stray stars fly to their goals and the score count up to about 89%. Click any new line to see its reasons. Click **Undo** to put everything back, then heal again. Answer one of the three yes/no questions on the right.
6. **Rescue the dark goal.** Click the dark **Reduce support load 30%** star, then **Rescue**. Look at the top suggestion, **Refund status** (11 requests, 5 from Acme Retail): the customer requests behind it, the organisations that raised them, the similar past epic and its outcome, and the suggested owner. Click **Create epic**. The star lights up.
7. **Try What-if.** Select any goal and choose **What if we drop this goal?** to see orphaned work, people and requests, and the new score. Nothing is saved.
8. **See a live star.** Keep the map open in one tab. In another tab, create an issue in the demo project, for example *"Page on-call when database failover fails"*. Within a few seconds a new star appears on the map and snaps to **99.95% platform uptime**.
9. **Open an issue.** Open any issue in the demo project and find the **Why this matters** panel: issue → epic → goal, goal progress, waiting customer requests and your impact. Open a stray issue to see a suggested goal with Accept.
10. **Ask Rovo.** Open Rovo chat, choose the **Starmap** agent and try the starters:
    - "How aligned is our work with our goals?"
    - "Which goals have no one working on them?"
    - "Does this work item serve a goal?" (while viewing an issue)
    - "Suggest features for our neglected goal"
11. **(Optional) MCP.** From any MCP client connected to your Atlassian site, list tools and call `get-alignment` or `find-dark-goals`.

To test on real data instead, skip step 3: create a goal with **Create your first goal**, and Starmap will analyse the newest 300 work items you can see.

---

## How Starmap maps to the judging criteria

| Criterion (20% each) | Where to look |
|---|---|
| Technical implementation | Nine Forge module types working together (global page, issue panel, product trigger, scheduled trigger, queue consumer, Rovo agent, actions, skill, `rovo:mcp`), plus Forge Realtime and KVS. Explainable engine written from scratch, no egress. Links stored as JQL-searchable issue properties. Undo batches. Loop-safe triggers. |
| Design | The star map makes alignment visible at a glance: bright, amber, dark. Heal animation, time-lapse slider, and a calm issue panel that fits Jira. Every automatic action shows its reasons and an Undo. |
| Impact | Answers a question every business team is asked ("is our work moving our goals?") without anyone linking work by hand. Rescue turns real customer requests into a goal-backed epic with an owner. On the demo, 60% to 89% alignment in one click. |
| Innovation | Goals as a living sky. Self-healing links with explained confidence and human questions for close calls. Dark-goal rescue built from JSM evidence and past outcomes. None of the ~166 public Codegeist 2026 repos we reviewed target goal alignment. |
| Presentation | 4-minute video built around one story: a goal nobody is working on, found, healed, rescued. Step-by-step test guide with a one-click demo dataset. |

## Bonus prizes

| Prize | What we built |
|---|---|
| Rovo agents | `rovo:agent` "Starmap" with 6 actions (get alignment, check goal fit, find dark goals, suggest features, explain issue, heal alignment) and conversation starters. Heal asks the user before writing. |
| Atlassian MCP | The same 6 actions exposed as `rovo:mcp` tools, plus a `rovo:skill` (`starmap-goal-fit`) that depends on the check-goal-fit tool. |
| Teamwork Graph | *(Keep only if shipped.)* Atlassian Goals imported read-only through Teamwork Graph and shown as stars with `source: atlassian`. |
| Marketplace | *(Keep only if listed.)* Starmap listed on the Atlassian Marketplace: [MARKETPLACE LINK]. |
