---
adr: 51
status: proposed
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-10)
area: projects, storage
related: [ADR 0021, ADR 0045, ADR 0047, CG-13]
replaces: []
terms: [Project, Project repo, Working copy]
rules: []
---
# 51. A project can start on one computer

## Context

Today a person can make a project without signing in, and it lives only on
their computer until they put it online. ADR 0045 says making a project makes
a GitHub repo, which would end that: nobody could try codegraph without a
GitHub account.

## Decision

**A project made without signing in is a project repo on this computer only:
a git repo with no GitHub copy.** It works like any other, its commits made
on this computer. Putting it online makes its GitHub repo, as making a project
signed in does (ADR 0049), and pushes its history there.

## Alternatives

- **No project without signing in:** simpler, but trying codegraph starts
  with a GitHub step.
- **Keep local projects in codegraph's own files (do nothing):** a second
  storage beside git for the same thing.

## Evidence

Codegraph already does git itself (ADR 0047); a repo with no remote needs
nothing more.

## Consequences

- **Good:** Codegraph can be tried with no account, and nothing is lost when
  the person signs in.
- **Bad:** A local project has one member and no calls until it is online.
- **Follow-up work:** CG-13 replaces `put-project-online` with making the
  GitHub repo and pushing.

## Revisit when

Nobody makes a project before signing in.
