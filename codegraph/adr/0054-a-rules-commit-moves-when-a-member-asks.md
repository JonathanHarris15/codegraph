---
adr: 54
status: accepted
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-21)
area: ontology map, check
related: [ADR 0048, CG-21]
replaces: []
terms: [Rules commit, Project repo, Rule]
rules: []
---
# 54. A rules commit moves when a member asks

## Context

ADR 0048 says codegraph moves each code repo's rules commit itself: when the
project repo's main line gains a rule, codegraph opens a pull request on each
code repo it reaches. But codegraph is a desktop app. Nothing of it runs when
nobody has it open, so "when main gains a rule" has no one to act on it.

## Decision

**A code repo's rules commit moves when a member asks.** Codegraph shows, for
each code repo, how far its rules commit is behind the project repo's main
line, and a button to bring it up to date, which opens the pull request ADR
0048 describes. Nothing opens these pull requests on its own.

## Alternatives

- **The next member with write access who opens codegraph:** automatic, but
  pull requests appear because someone happened to open the app.
- **A GitHub Action in the project repo:** truly automatic, but needs a token
  able to open pull requests on every code repo.

## Evidence

None beyond ADR 0048's.

## Consequences

- **Good:** No new credentials, and nothing happens nobody asked for.
- **Bad:** A code repo falls behind until someone presses the button.
- **Follow-up work:** CG-21 builds the button and the behind count.

## Revisit when

Code repos are often far behind because nobody pressed it.
