# Starmap

**Tagline (gallery):** Goals sit unworked for weeks because nobody links Jira work to them. Starmap links the work itself, using Teamwork Graph and Forge triggers, explains every link, and shows which goals have no work.

Alternative taglines:
1. Every task, mapped to why it matters. (current, matches the README)
2. Find the goal nobody is working on, before the quarter ends.
3. Link every Jira item to its goal. Each link explained, each batch undoable.

One-sentence pitch: Starmap links each Jira work item to the company goal it serves, explains each link, and when a goal has no work, suggests features that customers have already asked for.

---

## Inspiration

Maya runs product at a 200-person online store. On Monday her CEO asks: "Who is working on the support goal?"

She opens Jira. 140 open issues. None of them is linked to a goal.

The honest answer is "nobody, for five weeks". Nobody noticed.

(Maya is an illustrative persona, not a real customer.)

This is how it usually goes. A quarter starts with four or five goals. An incident pulls the team onto firefighting. Work keeps shipping, but nobody links it to anything, because linking is a manual step and it is the first one dropped when people are busy.

Goal and OKR apps show the goals people remember to link. **Starmap links the work itself, explains every link, and tells you which goals nobody is working on.**

## What it does

Starmap is a Jira app. Open **Apps → Starmap** and you see a light map of your goals and the work under them.

- **Each goal is a card in its own tinted zone.** The card shows a status lozenge (**On track**, **At risk** or **No work**), the owner's avatar and a bar for active work. Work items are dots on curved links to their goal.
- **Unlinked work waits in a tray** labelled "Not linked to a goal".
- **One number in the header:** the share of active work that serves a goal. In the sample company it reads **60%**, with one goal at **No work** and one **At risk**.

Follow Maya through it.

**1. Heal links.** She clicks **Heal links**. Starmap scores each unlinked item against every goal. Confident means link it. Close means ask a person. Weak means leave it. In the sample company that is 14 automatic links, 3 questions and 3 items left alone. Dots slide out of the tray to their goals and the score goes from **60% to 89%**, with a "+29 since heal" chip. Each link carries a written reason, for example *Shares "uptime", "outage" with this goal*. One **Undo** reverses the whole batch.

**2. Answer the close calls.** The three questions sit in the **Questions** side panel as yes/no prompts. Starmap does not guess on these.

**3. Rescue the goal with no work.** Healing cannot fix *Reduce support load 30%*: there is no work to link. Maya clicks **Rescue**. Starmap runs the same text matching over customer requests and past epics and suggests three features: **Refund status** (11 requests), **Order tracking** (8) and **Return label** (6). Each card lists the customer organisations, a similar past epic and its recorded outcome, and a suggested owner (the person who resolved most of those requests). She clicks **Create epic**. The epic is created in Jira and linked, and the goal's lozenge changes from **No work** to **On track**.

**4. New work links itself.** A teammate creates an issue in Jira. A Forge trigger scores it, writes the link, and Forge Realtime pushes the change to every open map. On our test site this took about 5 seconds, with a toast and an Undo.

**The normal case stays quiet.** Work that is already linked is left alone. Done items are not auto-linked. If a person rejects a suggested goal for an item, Starmap stops suggesting it there.

**Also in the app:**
- a 90-day time-lapse area chart of alignment;
- a what-if preview for dropping a goal (nothing is written);
- a "Why this matters" panel on every Jira issue;
- a Rovo agent with 6 actions, also exposed as Atlassian MCP tools;
- an **Activity** log listing each Atlassian API call Starmap made in the session, with the real issue key or ID and OK/Failed;
- a **Now try** bar that walks a first-time user through heal, rescue and a live link.

Install: [INSTALL LINK]. Video: [VIDEO LINK]. Code: https://github.com/priteshvirat24/starmap-codegeist. Judges need a Jira Cloud site; **Load demo data** builds the sample company in one project in about a minute.

## How we built it

Teamwork Graph was built to answer "what is connected to what". **We use it to find what is *not* connected: work that serves no goal, and goals that no work serves.**

| When this happens | Starmap calls | See it in |
|---|---|---|
| The map opens | Teamwork Graph (`atlassianUserGoalsAndProjects`) for Atlassian Goals, plus app goals in Forge KVS; Jira JQL search for work | Goal cards; Activity log |
| Heal links | Jira REST `PUT /rest/api/3/issue/{key}/properties/starmap` per link; batch saved in Forge KVS for Undo | Dots move; Activity shows each issue key |
| Create epic | Jira REST `POST /rest/api/3/issue` | Goal lozenge changes; Activity shows the new key |
| An issue is created or updated | Forge product trigger, then `publishGlobal` on Forge Realtime | Dot appears and links on every open map |
| Someone asks Rovo | Rovo agent actions, also `rovo:mcp` tools | Rovo chat, any MCP client |
| Daily | Forge scheduled trigger saves a snapshot | Time-lapse chart |

**The engine** (`src/engine/`) is plain JavaScript with no external calls.
- **Text signal:** TF-IDF similarity between each item and each goal. The shared terms are kept, so every match can say why.
- **Structure signal:** how the item's siblings in the same epic are already linked.
- **Thresholds:** 0.75 or more, with a clear margin over the runner-up, is linked automatically. 0.40 to 0.75 becomes a question. Lower is left alone.

**Links live on the issue.** Each link is a Jira issue property (`starmap`) holding the goal, who linked it (automatic or a person), the confidence and the reasons.

**One service module** sits behind the map, the issue panel, the trigger, the Rovo actions and the MCP tools, so all of them give the same answer.

**Forge pieces:** Custom UI global page (React), UI Kit issue panel, resolvers, product trigger, scheduled trigger, async events queue (for loading demo data), Forge Realtime, Forge KVS, Rovo agent with 6 actions, a Rovo skill, and `rovo:mcp`.

## Results

From `npm run eval` on 22 Dec 2026. **The team wrote every case.** They are synthetic Jira-style items, not customer data, scored against 7 goals. The fresh set was written blind, before any run, and not edited afterwards. The baseline links each item to the goal with the most shared words and does not ask.

**Fresh set, 26 cases (18 should link, 8 should link to nothing)**

| | Starmap engine | Keyword-overlap baseline |
|---|---|---|
| Automatic links | 8 (7 right, **1 wrong**) | 23 (9 right, **14 wrong**) |
| Wrong links on items that serve no goal | **0 of 8** | 7 of 8 |
| Asked a person instead of guessing | 11 | never asks |
| Missed (left alone, but it had a goal) | 3 | 2 |
| Automatic or asked, pointing at the right goal | 12 of 19 | 9 of 23 |

On the dev set (42 cases, used while building, so it flatters the engine), 15 of 16 automatic links were right. The baseline got 19 of 37 right.

**The engine links less often and asks more.** That trade is deliberate: a wrong automatic link costs more trust than a question.

**Known failures on the fresh set:**
- **F11:** "same day" auto-linked a leaver-account task to the shipping goal.
- **Three paraphrases with no shared words were missed.**
- **Four "no goal" items were asked about** rather than left alone.

26 cases is small. One case moves precision by several points, and the same team wrote the cases and the engine. Method and every failure: `eval/README.md`.

## Challenges we ran into

- **Confidence that means something.** Raw similarity between a one-line ticket and a paragraph-long goal is small and hard to read. We mapped it through a curve that does not reach certainty from text alone, combined it with the sibling signal, and added a margin rule: if the top two goals are close, Starmap asks.
- **Trigger loops.** Writing an issue property fires an update event. The trigger acts only when an issue is created or its summary, description or status changes, and it leaves already-linked items alone, so a link is written once.
- **Sibling structure can overpower the text.** In the dev set, "Bump shared eslint config" was auto-linked to the security goal because both its siblings serve that goal. We kept the case in the eval and report it rather than tuning it away.
- **Feature names without a language model.** Grouping requests was easy. Naming a group in a product manager's words was not. The most common adjacent word pair in a group gave names like "Refund status".
- **Teamwork Graph needs a user context.** Background jobs cannot call it, so the trigger and the daily snapshot reuse the last cached goal list.

## Accomplishments that we're proud of

Verified on a real Jira site on 22 Dec 2026 (development environment):
- **Heal** moved alignment from 60% to 89%, with 3 close calls held back as questions.
- **Rescue → Create epic** turned the support goal from No work to On track.
- **A new issue linked itself** in about 5 seconds, with a toast.
- **17 real Atlassian Goals** loaded through Teamwork Graph.
- **The Rovo agent** answered on real site data, and the issue panel showed each issue's goal.

On the blind fresh set, the engine made **0 wrong links on the 8 items that serve no goal**; the baseline made 7. 45 of 45 tests pass (`npm test`).

## What we learned

- **People accept automation that shows its work.** "Shares 'uptime', 'outage' with this goal" is easier to trust than a bare score.
- **Structure carries as much signal as text.** Epic membership and sibling links decide many cases on their own, and also cause the worst false link we found.
- **Asking is a feature.** We started out trying to raise link coverage. The eval showed the useful number is wrong links, and a question is cheaper than a wrong link.
- **Issue properties are underused.** Storing links there made them travel with the issue, without a separate database.

## What's next

- **Semantic matching for paraphrases,** inside Atlassian's platform, so "Paying takes too many taps" reaches the checkout goal. Questions stay for close calls.
- **Write links back to Atlassian Goals** through Teamwork Graph, if write access opens to apps, so the goal page shows its work.
- **A weekly note for goal owners:** what changed, which goal has no work, and the top rescue suggestion.
- **A real-site pilot** with one team, measuring how many suggested links people keep.

The question Maya's CEO asked should take one glance to answer.

---

# Not for the story box

## Built with

Atlassian Forge, Forge Custom UI, Forge UI Kit, Forge resolvers, Forge product triggers, Forge scheduled triggers, Forge async events (queue), Forge Realtime, Forge KVS storage, Teamwork Graph (Atlassian Goals), Jira Cloud REST API v3 (JQL search, issue properties, create issue), Rovo agents, Rovo actions, Rovo skills, Atlassian MCP (`rovo:mcp`), React, Vite, d3-force, JavaScript (Node.js), TF-IDF (written from scratch, no ML libraries, no external AI model).

## Category

Apps for Business Teams.

## Bonus prizes

| Prize | What a judge does | What happens | Where to see it |
|---|---|---|---|
| Rovo agent | Opens Rovo chat, picks **Starmap**, asks "Which goals have no one working on them?" | The agent calls the same service as the map and names the goal with no work | Rovo chat |
| Atlassian MCP (`rovo:mcp`) | Lists tools from an MCP client connected to the site | The 6 Starmap actions appear as tools (for example `get-alignment`) | MCP client |
| Teamwork Graph | Opens Starmap on a site that has Atlassian Goals | Goals load through Teamwork Graph and appear as cards beside app goals | Goal cards; Activity log shows the Teamwork Graph call |

Marketplace: not entered. Starmap is not published on the Marketplace.

## Links

1. Install: [INSTALL LINK]
2. Video: [VIDEO LINK]
3. Repo: https://github.com/priteshvirat24/starmap-codegeist

## Images (in this order; captions as written)

1. **One glance, one number.** The map at 60%: four goal cards, *Reduce support load 30%* marked No work, unlinked work in the tray. *(Thumbnail.)*
2. **Stray work finds its goal.** After Heal links, dots sit on their goals and the header reads 89% with "+29 since heal".
3. **Every link says why.** A selected link with its reason and the Undo toast.
4. **Close calls go to a person.** The Questions side panel with three yes/no questions.
5. **Customers already asked.** Rescue cards: Refund status (11 requests), Order tracking (8), Return label (6), with organisations, past epic and owner.
6. **The goal has work again.** After Create epic, the support goal shows On track.
7. **New work links itself.** A just-created issue linked on the map, with the toast; Forge trigger and Forge Realtime.
8. **Every call on the record.** The Activity log listing Jira, Teamwork Graph and Forge calls with real issue keys.
9. **Measured, failures included.** The fresh-set eval table.
10. **Ask it in Rovo.** The Starmap agent answering "Which goals have no one working on them?"

## Testing instructions for judges

About 5 minutes. You need a Jira Cloud site where you can create a project. Rovo is needed only for step 7.

1. **Install** Starmap from [INSTALL LINK] and accept the scopes (read and write Jira work, read users, app storage, read Teamwork Graph goals).
2. In Jira, open **Apps → Starmap**.
3. Click **Load demo data**, pick or create a project, and wait for the progress bar (about a minute). It creates a sample company, "Lumen Commerce": 4 goals, 9 epics, 52 issues and 40 customer requests, labelled `starmap-demo`. Nothing outside that project is changed.
4. Follow the **Now try** bar at the top:
   1. **Heal links.** Alignment goes from 60% to 89%. Click a link to read its reason. Try **Undo**, then heal again.
   2. **Open the goal with no work** (*Reduce support load 30%*).
   3. **Rescue it, then Create epic.** The goal changes from No work to On track.
   4. **Create a Jira issue and watch it link itself.** Keep the map open. In another tab, create an issue in the demo project, for example *Page on-call when database failover fails*. Within a few seconds it appears on the map, linked to *99.95% platform uptime*.
5. Open **Activity** in the header to see each Atlassian API call with its issue key.
6. Open any demo issue and find the **Why this matters** panel.
7. Optional: in Rovo chat, pick the **Starmap** agent and ask "Which goals have no one working on them?"

To use your own data instead, skip step 3. Starmap reads your Atlassian Goals through Teamwork Graph and analyses up to 300 work items in the scope you choose.
