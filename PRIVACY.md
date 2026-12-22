# Starmap privacy policy

_Last updated: 22 December 2026_

Starmap is an Atlassian Forge app for Jira, built for Codegeist 2026 by an individual developer.

## What Starmap reads
- Jira work items (summary, description, status, epic, labels) in the projects you choose.
- Atlassian Goals you can see, read through Teamwork Graph (name, status, target date, owner name).
- Jira Service Management requests in scope, used to count customer requests for "Rescue".

## What Starmap stores, and where
All data stays inside Atlassian's platform. Starmap makes **no calls to any server outside Atlassian**.
- **Jira issue properties** (key `starmap`): the goal an item is linked to, whether a person or Starmap made the link, the confidence and the reason.
- **Forge storage** (hosted by Atlassian):
  - goals you create in Starmap;
  - undo batches;
  - daily alignment snapshots;
  - your scope settings;
  - a cache of the Atlassian Goals Teamwork Graph returned to you, including goal owner names. This cache is stored under your Atlassian account ID, so each person sees only goals they can access. It is refreshed when it is older than 10 minutes.

## Removal
Uninstalling Starmap removes its Forge storage, as Forge does for every app. Issue properties stay on issues until deleted; you can remove links from Starmap at any time.

## Contact
Open an issue at https://github.com/priteshvirat24/starmap-codegeist/issues
