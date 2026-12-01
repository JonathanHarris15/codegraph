---
adr: 17
status: accepted
date: 2026-11-06
terms: [Member, Viewer, Working copy, GitHub copy, Project]
---
# 17. A member is a GitHub account

## Context

Status when written: Accepted. Replaces the pasted GitHub token.

Members need a name beside their cursor and their work, and a way to sign in
and out. The app also needs to reach GitHub for each member, to find repos and
compare working copies with GitHub copies. Today it does the second with a
token a person pastes in. A separate codegraph sign-in would mean two things to
sign in to, and a profile for the app to keep.

## Decision

Signing in with GitHub is the only way in, and the same sign-in gives the app
its reach into GitHub. A member's name and picture come from GitHub. A member
is known by GitHub's number for the account, not the username, which can change.

## Alternatives

- **A separate codegraph sign-in:** would mean two things to sign in to, and a profile for the app to keep.
- **A token a person pastes in:** how the app reached GitHub until now; the GitHub sign-in gives the same reach with no token to paste.

## Evidence

Not recorded when the decision was made.

## Consequences

- **Good:** No password or profile for the app to keep, and no token to paste.
- **Bad:** Anyone on a project needs a GitHub account, including a viewer who never
  touches code.

## Revisit when

Not recorded when the decision was made.
