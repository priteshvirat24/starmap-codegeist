# Starmap demo video script

Target length: 4:00 (allowed range 3:30 to 4:30). Upload to YouTube as Public or Unlisted.
Title: **Starmap: every task, mapped to why it matters (Codegeist 2026)**

One story the whole way through: a company whose support goal went dark, and nobody noticed.

Voiceover tone: calm, plain, like explaining it to a colleague. Short sentences. Let the visuals breathe.

---

## Before you record

- **Fresh demo.** Load the demo universe on the recording site just before you start, so the "days ago" dates look right. Do one full dry run, then reload the demo (or use Undo) so the sky is back at 60%.
- **Second tab ready** with Jira's Create issue dialog for the demo project, summary pre-typed: *Page on-call when database failover fails* (do not submit yet).
- **Rovo** chat open in a third tab with the Starmap agent selected.
- **MCP client** (for example Claude Desktop or another MCP client connected to Atlassian) open with the Starmap tools listed.

## Recording tips

- Record at **1920x1080**, 30 fps (60 fps if the star animations look choppy). Export 1080p H.264.
- Browser zoom **110 to 125%** so text is readable on a phone. Check that the whole star map still fits.
- **Hide bookmarks bar** (Cmd+Shift+B in Chrome), close other tabs, use a clean browser profile, turn off notifications (macOS Focus mode).
- Hide personal data: use a demo site name, no real email in the Atlassian header avatar if possible.
- Dark mode in Jira if the star map is dark, so the jump between screens is not harsh.
- Move the mouse slowly and pause on each result for a full second before talking about it.
- Record voiceover separately in a quiet room, then lay it over the screen capture. Easier to fix lines.
- Add captions (YouTube auto-captions, then correct "Rovo", "Forge", "JSM", "MCP").
- Light background music at low volume, fade out under the closing line.
- Keep zoom-ins (crop to 150%) for: the reasons on a link, the rescue evidence card, the new live star.

---

## Shot list

| Time | On screen | Voiceover |
|---|---|---|
| **0:00 - 0:10** HOOK | Open on the full star map, already loaded. Three goals glow. One sits dark in the corner. Slow zoom toward the dark star. Its label fades in: **Reduce support load 30%. 0 active work items.** | "This company has four goals. One of them has had nobody working on it for a month. And nobody noticed." |
| 0:10 - 0:25 | Title card over the sky: **Starmap. Every task, mapped to why it matters.** Then cut back to the map. | "This is Starmap. It maps every Jira work item to the company goal it serves, and it tells you when a goal goes dark." |
| 0:25 - 0:45 | Hover a big star (Cut checkout drop-off 20%), its constellation lines highlight. Hover a small star, tooltip shows the issue. Point at the score in the corner: **60% aligned**. | "Goals are the big stars. Work items are the small ones. The lines show which work serves which goal. Right now, only 60 percent of active work serves any goal at all." |
| 0:45 - 1:05 | Drag the time-lapse slider back 90 days. The sky is brighter, around 80%. Drag forward slowly; at week 6 the lines thin out and the support star fades. | "Here is how it happened. Ninety days ago, things were fine. Then an incident sprint pulled the team onto firefighting. Work kept shipping. It just stopped being linked to anything." |
| **1:05 - 1:50** HEAL THE SKY | Click **Heal the sky**. Stray stars fly along new lines to their goals. Score counts up to **89%**. Zoom in on one new link and its reasons: *Shares "incident", "failover", "outage" with this goal. 2 of 2 issues in this epic already serve this goal.* Show the questions panel: *Does "Wallet payments in the iOS app" serve "Grow mobile conversion"?* Click **Yes**. Then click **Undo**, everything snaps back, click **Heal** again. | "So Starmap heals the sky. It found 14 stray items it was sure about and linked them. Every link says why: shared words with the goal, and what the neighbouring issues already serve. When it's a close call, it doesn't guess. It asks. And if you don't like what it did, one click undoes the whole batch. Sixty percent to eighty-nine, in one click." |
| 1:50 - 2:00 | Pan back to the dark support star, still dark. | "But healing can't fix this one. There's no work to link. Nobody is working on it." |
| **2:00 - 2:45** RESCUE + IGNITE | Click the dark star, then **Rescue**. Three suggestion cards slide in: **Refund status** (11), **Order tracking** (8), **Return label** (6). Zoom on the top card: **Refund status**. 11 customer requests, 5 from Acme Retail, similar past epic *Self-serve refunds v1: Cut refund tickets 18%*, suggested owner Rosa Jimenez. Click an evidence key to show it is a real JSM request. Click **Create epic**. The star ignites: brightens, new line appears, score ticks up. | "So Starmap rescues it. It reads your Jira Service Management requests and finds what customers keep asking about that serves this goal. The top suggestion: refund status. Eleven customer requests, five of them from Acme Retail. Last time the team shipped something like this, refund tickets dropped 18 percent. And Rosa resolved most of these requests, so she's the natural owner. Create the epic... and the star lights up." |
| **2:45 - 3:05** LIVE STAR | Switch to the second tab, submit the pre-typed issue *Page on-call when database failover fails*. Switch back to the map. A few seconds later a new small star fades in and glides along a new line to **99.95% platform uptime**. Toast: *New work linked to 99.95% platform uptime (reasons)*. | "It also works live. Create a new issue in Jira... and a few seconds later it appears in the sky, already linked to its goal, with reasons." |
| 3:05 - 3:20 | Select the checkout goal, click **What if we drop this goal?** Panel shows orphaned work, people and unanswered requests, and the new score. | "Planning to cut a goal? Preview it first: which work loses its purpose, which people, which customers. Nothing is saved." |
| 3:20 - 3:35 | Open an issue in Jira. Scroll to the **Why this matters** panel: issue → epic → goal, goal progress, waiting requests, "your impact this month". | "And every engineer sees it where they work. Open any issue: here's the goal it serves, how that goal is doing, and the difference your work has made this month." |
| **3:35 - 3:55** ROVO + MCP | Rovo chat, Starmap agent. Click starter *Which goals have no one working on them?* Answer lists the goals. Then type *Suggest features for it* and show the evidence-backed answer. Quick cut (3 seconds) to an MCP client calling `find-dark-goals` and getting the same result. | "Starmap is also a Rovo agent. Ask it which goals have no one working on them, or for features that would move one. The same six actions are available as MCP tools, so any assistant connected to Atlassian gets the same answers." |
| 3:55 - 4:10 | Simple card with three lines: **Runs on Forge. No external AI calls. No data leaves Atlassian.** Then: **Every link explained. Every change undoable.** | "Everything runs on Forge. No external AI, no data leaving your site. Every link is explained, and every change can be undone." |
| **4:10 - 4:20** CLOSE | Back to the full sky, all four goals glowing. Slow pull-out. Logo + tagline + install link. | "Your goals are already in the sky. Starmap shows you which ones are dark, and helps you light them." |

---

## Lines to keep handy (if you need to trim or extend)

- Trim option (saves ~15s): cut What-if (3:05 to 3:20).
- Trim option (saves ~10s): shorten the time-lapse to a single drag.
- Extend option: show JQL search `issue.property[starmap].linkedBy = "auto"` returning the healed issues. Line: "Links live on the issues themselves, so you can search them in JQL."

## Checklist before upload

- [ ] Length between 3:30 and 4:30
- [ ] Hook (dark goal) lands in the first 10 seconds
- [ ] Every number spoken matches what is on screen
- [ ] No real customer, company or personal data visible
- [ ] Captions corrected
- [ ] Video link pasted into Devpost and the README
