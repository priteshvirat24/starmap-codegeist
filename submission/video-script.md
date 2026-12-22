# Starmap video script (final cut)

- **File:** `submission/video/starmap-demo.mp4` (1920x1080, H.264 + AAC), captions in `submission/video/starmap-demo.srt`.
- **Length:** 3:41 (narration ends 3:34, then a 7-second end card). Hard limit 5:00.
- **Title:** Starmap: every task, mapped to why it matters (Codegeist 2026)
- **One story:** Maya's support goal has had no work for five weeks. Starmap finds it, heals the links, rescues the goal, and links new work live.
- **Voice:** AI-generated with ElevenLabs (`eleven_v3`, premade voice "George"), one clip per beat; credited on the end card.
- **Music:** original, synthesised for this video (`submission/video/remotion/scripts/music.py`), kept under the voice.
- **Footage labels:** "App preview · sample data" on clips recorded from the app's local preview mode (`?lumen&demo`: the real engine over the same Lumen sample data the seeder loads into Jira). "Live Jira site · development environment" on screenshots from our Jira site (22 Dec 2026). "Illustrative story" on the two opening scenes.
- **Numbers spoken match the screen and HACKATHON.md:** 60% → 89%, 20 not linked, 14 links, 3 questions, 11 requests, 91%, eval 8 (1 wrong) vs 23 (14 wrong), 3 paraphrases missed.

## Script

Times are from the render. Each beat's picture is cut to its voice clip.

| Time | Beat | Shot (source label) | Narration |
|---|---|---|---|
| 0:00-0:08 | The moment | One chat message on a plain ground: "Who is working on the support goal?" (Illustrative story) | Monday morning. Maya's CEO asks her one question. Who is working on the support goal? |
| 0:08-0:20 | The turn | Jira-like list, "All work · 140 open", Goal column reads "No goal" on every row and is highlighted; a card "Reduce support load 30% · No work · for 5 weeks" (Illustrative story) | She opens Jira. A hundred and forty open issues. Not one is linked to a goal. The honest answer is nobody. For five weeks. |
| 0:20-0:31 | Contrast line | Text, word-timed | Goal apps show the goals people remember to link. Starmap links the work itself, explains every link, and shows which goals nobody is working on. |
| 0:31-0:41 | The map | Starmap at 60%; push in on the score, the "Not linked to a goal" tray (20), the "No work" goal (App preview) | This is Starmap, inside Jira. Alignment: sixty percent. Twenty items serve no goal, and one goal has no work at all. |
| 0:41-0:55 | **Heal** | Click Heal links; dots slide to their goals; 60% → 89%; toast "Linked 14 items to goals. Alignment 60% → 89%. Undo". Tag: "14 links written · Jira REST · PUT issue property" (App preview) | She clicks Heal links. Starmap scores every unlinked item against every goal. Fourteen it is sure about, so it links them. Sixty percent, to eighty-nine. |
| 0:55-1:04 | Why + Undo | Live hover card on SHOP-53: "Linked automatically to 99.95% platform uptime, 91% confidence, shares 'platform', 'latency', 'budget'" (Live), then Undo in the toast (App preview) | Each link says why: the words it shares with the goal, and what its siblings already serve. One Undo reverses the whole batch. |
| 1:04-1:09 | Questions | Live "Questions for you" with 3 yes/no questions (Live) | Three are close calls. So it asks her, instead of guessing. |
| 1:09-1:18 | Live proof | Live map at 89%, "+29 since heal" (Live) | And this is our live Jira site. Same data, same result: eighty-nine percent, written to each issue. |
| 1:18-1:27 | Rovo | The "No work" card (App preview), then Rovo's Starmap agent answering "Which goals have no one working on them?" with Reduce support load 30% (Live). Tag: "Rovo · Starmap agent" | But one goal still has no work. Ask the Starmap agent in Rovo, and it names it: Reduce support load. |
| 1:27-1:45 | **Rescue** | Click Rescue; 25 customer-request dots appear; cards (App preview); then live evidence: Refund status, 11 requests, Acme Retail 5, similar past epic SHOP-6 (cut refund tickets 18%), suggested owner (Live) | So she clicks Rescue. The same matching runs over customer requests and past epics. Top idea: refund status. Eleven requests, from named customers. A similar past epic, and what it achieved. A suggested owner. |
| 1:45-1:51 | Create epic | Create epic → Create; the goal turns On track; toast "…is on track again" (App preview) | Create epic. The goal is on track again. |
| 1:51-2:08 | **Live link** | New issue auto-linked with toast and Undo; tags "Forge trigger · avi:jira:created:issue" and "Forge Realtime · publishGlobal" (App preview); then the live toast "New: SHOP-102 → 99.95% platform uptime (91%) · Undo" (Live) | New work links itself. A teammate creates an issue. A Forge trigger scores it and writes the link. Forge Realtime pushes it to every open map. On the live site: platform uptime, ninety-one percent, with Undo. |
| 2:08-2:23 | Activity log | Live Activity panel: Forge Realtime, Jira REST PUT …/SHOP-102/properties/starmap, Forge trigger avi:jira:created:issue, Teamwork Graph read (Live) | Every step is on the record. The Activity log lists each Atlassian call: the trigger, each issue property written, the Realtime push, the Teamwork Graph read. Real keys. |
| 2:23-2:37 | Normal case | Map at 89% (App preview); live "Why this matters" issue panel on SHOP-53 (Live); time-lapse playing (App preview) | Work that is already linked is left alone. Done work is never auto-linked. Inside any issue, a panel shows the goal it serves. And a time-lapse shows the week alignment slipped. |
| 2:37-2:48 | Architecture | Six boxes, built up as spoken: Teamwork Graph, Jira work + requests, Starmap engine (Forge), goals made in the app, issue property, Map · Rovo · MCP | Goals come from Teamwork Graph, plus goals made in the app. Links live on the Jira issue itself. The same engine is a Rovo agent, and MCP tools. |
| 2:48-2:55 | Key insight | Text over the blurred live map | Teamwork Graph was built to show what is connected. We use it to find what is not. |
| 2:55-3:12 | Eval | Fresh-set table from HACKATHON.md: engine 8 automatic links (7 right, 1 wrong) vs baseline 23 (9 right, 14 wrong); 0 of 8 vs 7 of 8 wrong links on no-goal items; asked 11 vs never; missed 3 vs 2. "26 synthetic Jira items, written by our team before any run" | Does it link the right things? We wrote twenty-six synthetic cases, blind, before any run. Starmap made eight automatic links. One was wrong. A keyword baseline made twenty-three. Fourteen were wrong. |
| 3:12-3:22 | The limit | "Matching is lexical: shared words, not meaning." Known failures: 3 paraphrases missed, 1 wrong link on "same day", 4 no-goal items asked about (over the Questions panel, App preview) | The matching is lexical: shared words, not meaning. It missed three paraphrases. That is why close calls go to a person. |
| 3:22-3:33 | Close | The support goal's panel, now On track with the new Refund status epic (App preview) | Who is working on the support goal? Now Maya can answer at a glance. Starmap links the work itself, and shows which goals nobody is working on. |
| 3:34-3:41 | End card | Starmap, tagline, contrast line, github.com/priteshvirat24/starmap-codegeist, "install link on the Devpost page", sponsor features, disclosures (illustrative persona, preview vs live footage, synthetic eval, "Voice: AI-generated (ElevenLabs)", original music) | (none) |

Narration: 442 words.

## How it was made

- `submission/video/remotion/`: the Remotion project (`npx remotion render StarmapDemo`). `scripts/timeline.py` builds the beat timing and captions from the voice clips; `scripts/music.py` writes the music bed.
- Preview footage: `npm run dev` in `static/starmap`, opened at `/?lumen&demo&nolive`, driven by a Playwright script and captured in slow motion (the page clock and CSS animations slowed 10x, then sped back up) so the motion is smooth.
- The clips (`public/clips/*.mp4`) and renders are not in git (see `.gitignore`).

## Checks before upload

- [x] Under 4:30 (3:41). `check_video.py --max-seconds 270` passes: 1920x1080, -14.2 LUFS, no silences over 1.5s, no still over 5s.
- [x] Hook in the first 8 seconds; product on screen by 0:31.
- [x] Spoken numbers match the screen and HACKATHON.md.
- [x] "Teamwork Graph", "Forge trigger", "Forge Realtime", "Rovo" and "MCP" are both spoken and on screen.
- [x] Eval slide says the cases are synthetic and written by the team; the weakness is spoken.
- [x] Preview footage and live screenshots are labelled.
- [ ] Upload to YouTube (Public or Unlisted), check it plays logged out, paste the link into devpost.md and the README.
- [ ] Replace "install link on the Devpost page" if you want the install URL itself on the end card.
