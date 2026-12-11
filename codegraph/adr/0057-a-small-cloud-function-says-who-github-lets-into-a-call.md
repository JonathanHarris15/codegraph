---
adr: 57
status: accepted
date: 2026-12-11
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-16, CG-24)
area: calls, firebase, github
related: [ADR 0046, ADR 0052, ADR 0056, CG-16, CG-24, desktop/docs/firebase.md]
replaces: []
terms: [Call, Pending changes, Member, Project repo]
rules: []
---
# 57. A small Cloud Function says who GitHub lets into a call

## Context

A call's pending changes live in Firebase (ADR 0046), and only the project
repo's members may read or write them. A project's roles are what GitHub
grants on its repo (ADR 0052), but Firebase's rules cannot ask GitHub
anything. Today's `roomMembers` rule lets anyone signed in add themselves to
any room, a gap `desktop/docs/firebase.md` already names.

## Decision

**A small Cloud Function stands between GitHub and Firebase's rules.** A
member's app hands it their GitHub token and the project repo; it asks GitHub
what that member may do there and writes `read` or `write` into a record only
it can write. Firebase's rules let a member into a call's data only as that
record says. It is built with calls, in CG-16, the first ticket that puts real
data in Firebase, and it closes today's `roomMembers` gap.

## Alternatives

- **The same function, built later in CG-24:** calls would ship relying on
  the app's own check until then.
- **No server; rules only ask for sign-in:** anyone who signs in to Firebase
  directly could read any call.
- **Do nothing:** keeps today's gap, where anyone signed in can join any room.

## Evidence

`desktop/docs/firebase.md` (the `roomMembers` gap). GitHub answers a member's
access to a repo in one request (`GET /repos/{owner}/{repo}` with their token,
whose `permissions` field gives it).

## Consequences

- **Good:** Calls are guarded by what GitHub says, not by the app alone.
- **Bad:** The one piece of codegraph that runs on a server; it needs
  deploying and a Firebase plan that runs functions.
- **Bad:** A member who loses access on GitHub keeps it in a call until the
  record is asked again; the app asks at each join.
- **Follow-up work:** CG-16 builds and deploys it; CG-24 drops the old rules.

## Revisit when

Codegraph signs in as a GitHub App, which could let Firebase trust GitHub's
answer more directly.
