# Starmap engine evaluation

Run it: `npm run eval`. It writes the raw per-case results to `eval/results/dev.json` and `eval/results/fresh.json`, and the totals to `eval/results/summary.json`. Every number below comes from that run. The engine is deterministic, so a rerun gives the same numbers.

## Method

- **Goal set.** The 4 demo goals in `src/data/demoUniverse.js` (checkout, support, mobile, reliability), plus 3 more plausible goals in `eval/universe.mjs`: search conversion, SOC 2 audit, and same-day shipping. Each case is a choice between 7 goals or "no goal".
- **How the engine is run.** It runs the way the app runs it. Each case is added on its own as an unlinked, active issue (`EVAL-1`) to a copy of the full demo site: 9 epics, 52 issues, and the linked epics that give goals their vocabulary. Then `analyze(data, { now: DEMO_NOW })` is called and we read that issue's `suggestion` (`action`, `goalId`, `confidence`, `reasons`). For a sibling case, the case also creates an unlinked epic with some children already linked to a goal (or reuses demo epic `EP-8`). Nothing in `src/` was changed.
- **Baseline (keyword overlap).** It tokenizes item text (summary + description) and goal text (name + description) with the engine's own `tokenize` (same stopwords and stemmer). It picks the goal with the most shared distinct tokens and links it if at least 1 token is shared. It never asks. Ties go to the goal listed first, and these ties are recorded in `tiedWith`.
- **Outcomes per case.**
  - Case with a goal: `auto-correct`, `auto-wrong` (a false link to the wrong goal), `ask-right-goal`, `ask-wrong-goal`, or `missed` (action `none`).
  - Null case: `correct-none`, `asked-on-null`, or `false-link-on-null`.
- **Derived metrics.**
  - Auto-link precision = correct auto-links ÷ all auto-links.
  - Right-goal share = auto + ask decisions that point at the right goal ÷ all auto + ask decisions. Any decision on a null case counts as wrong.

## Who wrote the cases

The team wrote every case. They are synthetic, realistic Jira-style summaries and descriptions, not real customer data. Labels (a goal id, or `null` for "should not link") were set on meaning alone.

- **Dev set** (`cases.dev.json`, 42 cases: 27 with a goal, 15 null). It has easy cases, paraphrases with few shared words, buzzword traps, generic chores, and sibling-structure cases. These include one epic with siblings split across goals and one where the siblings point to a goal the item does not serve.
- **Fresh set** (`cases.fresh.json`, 26 cases: 18 with a goal, 8 null). It was written blind, before the engine or the baseline had been run on any case. The fresh file's SHA-256 was taken before the first run and matches the hash stored in `results/fresh.json` (`6b7488fe…85e1`). The engine was not changed at any point, and no fresh case or label was edited after the run.

## Results: dev vs fresh, engine vs baseline (counts)

| | Dev engine | Dev baseline | **Fresh engine** | **Fresh baseline** |
|---|---:|---:|---:|---:|
| Cases (with goal / null) | 42 (27/15) | 42 (27/15) | 26 (18/8) | 26 (18/8) |
| Auto-links, right goal | 15 | 19 | **7** | **9** |
| Auto-links, wrong goal | 0 | 7 | **1** | **7** |
| Asked, right goal | 8 | 0 | **5** | 0 |
| Asked, wrong goal | 0 | 0 | **2** | 0 |
| Missed (should link, did nothing) | 4 | 1 | **3** | **2** |
| Null cases: correctly left alone | 7 of 15 | 4 of 15 | **4 of 8** | **1 of 8** |
| Null cases: asked a person | 7 | 0 | **4** | 0 |
| Null cases: false link | 1 | 11 | **0** | **7** |
| **All false links** | 1 | 18 | **1** | **14** |
| Auto-link precision | 15/16 = 0.938 | 19/37 = 0.514 | **7/8 = 0.875** | **9/23 = 0.391** |
| Auto + ask pointing at the right goal | 23/31 = 0.742 | 19/37 = 0.514 | **12/19 = 0.632** | **9/23 = 0.391** |

**Headline (fresh set).**
- The engine made 8 automatic links. 7 were right and 1 was wrong. The baseline made 23 links, of which 9 were right and 14 were wrong.
- Of the 18 fresh items that should link, the engine linked 7 by itself and sent another 5 to a person with the right goal. It missed or misrouted 6.
- The engine asks a person often. On fresh, 4 of the 8 "no goal" items became questions, so a person has to say no to them.

## Every fresh-set false link and miss (engine), with the engine's own reason

| Case | Expected | Engine did | Confidence | Engine's reason |
|---|---|---|---:|---|
| F11 "Wipe leavers' laptops and close their accounts the same day" | g-security | **auto-linked to g-fulfilment** (false link) | 0.79 | Shares "same", "day" with this goal |
| F09 "Paying takes too many taps" | g-checkout | missed (none) | 0.18 | Shares "before" with this goal |
| F12 "Boxes are sitting on the dock overnight" | g-fulfilment | missed (none; top guess g-support) | 0.39 | Shares "label", "print" with this goal |
| F13 "Page someone when the site goes dark at night" | g-reliability | missed (none; top guess g-search) | 0.38 | Shares "site" with this goal |
| F10 "People type 'tshirt' and get nothing" | g-search | asked, wrong goal (g-security) | 0.49 | Shares "type" with this goal ("SOC 2 Type II") |
| F26 "Search API timeouts during sale" | g-reliability | asked, wrong goal (g-search) | 0.65 | Shares "search" with this goal |

Questions raised on fresh null cases (no link was made, but a person is asked): F14 AWS bill refund (g-support, "refund", "ask"), F16 office search (g-search, "search"), F17 marketing-site redesign (g-search, "site"), and F19 React upgrade in admin UI (g-security, "admin").

**Labels we would question (kept unchanged).** F26 (search API timeouts during a sale) was labelled reliability because it is an outage. A reasonable reviewer could say it also serves search conversion. We did not change the label.

The one dev-set false link was D35, "Bump shared eslint config". It was auto-linked to g-security at 0.92 because 2 of 2 siblings serve that goal. The sibling signal alone is enough to pass the auto threshold, even when the item's own text says nothing about the goal.

## Limits

- **Small and synthetic.** 26 fresh cases are enough to show the pattern but not to give tight numbers: one case changes precision by several points. The same team wrote the cases and the engine, so the wording may unconsciously suit the engine.
- **Lexical, not semantic.** Paraphrases with no shared words are missed (F09, F12, F13). Common words that are not on the stopword list drive wrong suggestions: "same day", "type", "before", "every", "site".
- **Sibling structure can overpower the text.** 2 of 2 linked siblings alone give 0.90 confidence, which is above the auto threshold. It is right when the epic is focused (all sibling cases with a goal were auto-linked correctly) and wrong for upkeep work under a themed epic (D35).
- **Caution costs coverage.** The engine avoids false links mostly by asking. On fresh, 11 of its 19 decisions were questions, and 4 of those were about items that should not link at all.
- **One item at a time.** Each case is evaluated alone inside the demo site. On a real site, IDF weights, and so the confidences, shift with the rest of the backlog.
- **Weak baseline by design.** Keyword overlap with first-goal tie-breaking is a floor, not a competitor. It shows what TF-IDF weighting, the thresholds and the margin rule add. It does not show how the engine compares with an embedding or LLM classifier.
