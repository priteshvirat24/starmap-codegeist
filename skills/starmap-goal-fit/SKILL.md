---
name: starmap-goal-fit
description: Check that Jira work serves a company goal before planning, prioritising, or creating it. Uses Starmap to find the goal a work item serves (with confidence and reasons), the overall goal alignment, and evidence-backed features for neglected goals. Use whenever an agent plans sprints, triages backlogs, writes epics, or is asked "why does this matter".
allowed-tools: check-goal-fit get-alignment suggest-features
---

# Starmap goal fit

Use this skill before you plan, prioritise, or create Jira work. Its job: make sure effort goes to the company's goals, and say so with evidence.

## When to use it

- Planning a sprint, triaging a backlog, or ranking work items.
- Writing or proposing a new epic or story.
- Someone asks "why are we doing this?", "does this matter?", or "what should we build next?".

## Steps

1. **Get the big picture once** with `get-alignment` (pass `projectKey` if the work is in one project). Note the score, which goals are lit, at risk, or dark, and the top unlinked items.
2. **Check each work item** you plan to touch with `check-goal-fit` and its issue key.
   - `fits: true`: keep it, and name the goal it serves (and the epic it inherits from, if `via` says so).
   - Not linked but a suggestion with confidence of 40% or more: recommend linking it to the suggested goal, quoting the confidence and reasons.
   - No suggestion, or confidence below 40%: flag it as "serves no goal" and ask whether it should be done now.
3. **Fill gaps for neglected goals.** If `get-alignment` lists dark goals, call `suggest-features` with the goal's name. Propose the top idea with its evidence: customer-request count, example request keys, top customers, similar past epic, suggested owner.
4. **Prioritise**: work that serves an at-risk or dark goal, or that customers are waiting on, goes first. Work that serves no goal goes last.

## Output rules

- Cite every issue key and every goal by name. Never invent goals, keys, or numbers that the tools did not return.
- Show confidence as a percentage with at most two reasons.
- Keep it to a short bullet list ending with one recommended next step.
- Do not change data with this skill. If links should be applied, hand over to the Starmap agent, which previews and asks the user before healing.
