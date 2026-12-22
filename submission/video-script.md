# Starmap video script

- **Length:** 4:15 planned. Hard limit 5:00; keep it under 4:30.
- **Title:** Starmap: every task, mapped to why it matters (Codegeist 2026)
- **One story:** Maya's support goal has had no work for five weeks. Starmap finds it, heals the links, rescues the goal, and links new work live.
- **Voice:** calm and plain, about 130 words a minute. Short takes; retake any stumble.
- **Numbers spoken must match the screen:** 60% → 89%, +29, 14 links, 3 questions, 11 / 8 / 6 requests, about 5 seconds, eval table from HACKATHON.md.

## Before recording

- Load demo data on the recording site just before you start. Do one dry run, then reload the demo so the map is back at 60%.
- Tab 2: Jira's Create issue dialog in the demo project, summary typed: *Page on-call when database failover fails*. Don't submit yet.
- Tab 3: Rovo chat with the Starmap agent selected.
- An MCP client connected to the site with the Starmap tools listed.
- Light Jira theme. Browser zoom 110-125%. Bookmarks bar hidden, notifications off, no personal email visible.
- Record 1920x1080. Zoom crops (150%) on: a link reason, a rescue card, the live toast, the Activity log.

## Script

| Time | Shot | On-screen text | Narration |
|---|---|---|---|
| **0:00-0:12** | Plain background. One line of chat text appears: *"Who is working on the support goal?"* | "Who is working on the support goal?" | "Monday morning. Maya's CEO asks one question. Who is working on the support goal?" |
| 0:12-0:24 | Jira issue list in the demo project, no goal shown on any row. Slow scroll. Small corner label: "Illustrative story. Sample data." | 140 open issues. None linked to a goal. | "She opens Jira. A hundred and forty open issues. None of them is linked to a goal. The honest answer is nobody. For five weeks." |
| 0:24-0:34 | Cut to Starmap at 60%. Goal cards in tinted zones; *Reduce support load 30%* shows the **No work** lozenge. Unlinked dots in the "Not linked to a goal" tray. | **Starmap.** Links the work itself. Explains every link. Shows which goals have no work. | "Goal apps show the goals people remember to link. Starmap links the work itself, explains every link, and shows which goals nobody is working on." |
| **0:34-1:10** HEAL | Click **Heal links**. Dots slide from the tray along curved links. Header counts 60% → **89%**, chip "+29 since heal". Zoom on one link reason. Then the Questions panel with three yes/no questions. Click **Undo**, everything returns, heal again. | Heal links: 14 linked · 3 questions · 3 left alone. 60% → 89% | "She clicks Heal links. Starmap scores every unlinked item against every goal. Fourteen it is confident about, it links. Each link says why: shared words with the goal, and what its siblings already serve. Three are close calls, so it asks her instead of guessing. One Undo reverses the whole batch. Sixty percent to eighty-nine." |
| 1:10-1:16 | Pan to the support goal card, still **No work**. | No work to link. | "But healing can't fix this one. There is no work to link." |
| **1:16-1:52** RESCUE | Open the goal, click **Rescue**. Three cards: **Refund status** (11), **Order tracking** (8), **Return label** (6). Zoom on Refund status: organisations, similar past epic and its outcome, suggested owner. Click **Create epic**. Lozenge changes from **No work** to **On track**; toast names the new issue key. | Rescue: features backed by counted customer requests | "So she clicks Rescue. The same matching runs over customer requests and past epics. Top suggestion: refund status. Eleven requests, from named customer organisations. A similar past epic, and what it achieved. And the person who resolved most of these requests, as owner. Create epic. The goal is on track again." |
| **1:52-2:14** LIVE | Tab 2: submit the issue. Back to the map. About 5 seconds later a dot appears and moves to *99.95% platform uptime*. Toast with reason and Undo. | Forge trigger → Forge Realtime | "New work links itself. A teammate creates an issue. A Forge trigger scores it and writes the link. Forge Realtime pushes it to every open map. About five seconds." |
| **2:14-2:34** PROOF | Click **Activity** in the header. List of entries: Teamwork Graph goal load, `PUT …/issue/{key}/properties/starmap` for each healed key, `POST /rest/api/3/issue` for the new epic, Forge Realtime publish. Zoom on real issue keys. | Activity: every Atlassian API call, with real IDs | "Every step is on the record. The Activity log lists each Atlassian call Starmap made: the Teamwork Graph read, each issue property it wrote, the epic it created. Real keys, real calls." |
| **2:34-3:00** HOW | Simple diagram, five boxes: Teamwork Graph goals + Jira work → engine → issue property → Forge trigger + Realtime → map, Rovo, MCP. | **Teamwork Graph** · **Forge Realtime** · **Forge triggers** · **Rovo** · **MCP** | "Goals come from Teamwork Graph, Atlassian Goals, plus goals made in the app. Teamwork Graph was built to show what is connected. We use it to find what is not: work that serves no goal, and goals that no work serves. Links are stored on the Jira issue itself. Forge triggers handle new work. Forge Realtime updates the map." |
| **3:00-3:20** ROVO + MCP | Rovo chat, Starmap agent: ask "Which goals have no one working on them?" Answer names the support goal. Cut 3 seconds to an MCP client calling `get-alignment`. | Rovo agent · 6 actions · same actions as MCP tools | "The same engine is a Rovo agent with six actions. Ask which goals have no one working on them. The same six actions are MCP tools, so other assistants connected to Atlassian get the same answer." |
| **3:20-3:52** EVAL | The fresh-set table from devpost.md, full screen. Highlight row by row. Then the three known failures as a short list. | Fresh set, 26 synthetic cases, written by our team before any run. Engine: 8 auto-links, 1 wrong. Baseline: 23, 14 wrong. 0 of 8 wrong links on no-goal items (baseline 7 of 8). | "Does it link the right things? We wrote twenty-six synthetic test cases blind, before any run. The engine made eight automatic links. One was wrong. A keyword baseline made twenty-three. Fourteen were wrong. On items that serve no goal, the engine made no wrong links. The baseline made seven. The engine asks more and links less. That is on purpose. It still fails: one wrong link on the words 'same day', three paraphrases missed, four no-goal items asked about." |
| 3:52-4:02 | Map, then the "Why this matters" panel on a Jira issue. | Matching is lexical, not semantic. | "Matching uses shared words and structure, not meaning. That is why close calls go to a person." |
| **4:02-4:15** CLOSE | Back to the map at 89%, every goal card On track or At risk, none No work. Then end card. | Starmap. Every task, mapped to why it matters. · Install: [INSTALL LINK] · Code: github.com/priteshvirat24/starmap-codegeist · Load demo data, then follow "Now try". | "Who is working on the support goal? Now Maya can answer in one glance. Starmap." |

Narration: about 450 words, about 3:30 of speech at 130 words a minute. The rest of the 4:15 is pauses while each result sits on screen.

## If you need to trim

- Cut 3:52-4:02 (saves 10 s).
- Shorten the Undo moment in HEAL (saves 5 s).
- Do not cut the hook, heal, rescue, live link, Activity log or eval table.

## Checks before upload

- [ ] Under 4:30, uploaded to YouTube as Public or Unlisted, plays logged out.
- [ ] Hook lands in the first 12 seconds.
- [ ] Every spoken number matches the screen.
- [ ] "Teamwork Graph", "Forge Realtime", "triggers", "Rovo" and "MCP" are both spoken and on screen.
- [ ] Eval slide says the cases are synthetic and written by the team.
- [ ] No night-sky or "dark goal" wording left in narration or captions.
- [ ] Captions corrected (Rovo, Forge, MCP, Jira).
- [ ] Link pasted into devpost.md and README.
