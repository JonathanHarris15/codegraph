---
adr: 50
status: accepted
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-10)
area: sketches, storage
related: [ADR 0045, ADR 0046, CG-10]
replaces: []
terms: [Loose sketch, Sketch library, Member, Project repo]
rules: []
---
# 50. A member's loose sketches live in a repo of their own

## Context

A member's own sketch library, their loose sketches, lives in Firebase today.
Once projects move to project repos (ADR 0045), Firebase is meant to hold
nothing but live work between members (ADR 0046). Loose sketches need another
home.

## Decision

**A member's loose sketches live in a private GitHub repo in their own
account, `<login>/codegraph-sketches`.** Codegraph makes it the first time
they keep a loose sketch, and it holds their sketch library laid out as a
project repo's is. Moving a loose sketch into a project copies it into that
project repo and removes it from theirs. Until they sign in, loose sketches
stay on their computer, as a local project's files do (ADR 0051).

Sharing one loose sketch with other people is retired: a private repo cannot
share one sketch without sharing all of them. To share a loose sketch, a
member moves it into a project. CG-23 moves sketches already shared into
their owner's sketch library and tells the others they no longer see them.

## Alternatives

- **Stay in Firebase:** no change, but Firebase keeps a second kind of storage
  forever, against ADR 0046.
- **A repo per shared sketch:** keeps sharing one sketch, but multiplies
  repos for little gain; a project is already the thing for sharing.
- **On this computer only:** simple, but a loose sketch no longer follows the
  member between computers.

## Evidence

Making a repo is in the `repo` scope members already grant (ADR 0045).

## Consequences

- **Good:** One way to store everything; loose sketches get history too.
- **Bad:** One more repo in each member's GitHub account.
- **Bad:** People who were shown a single sketch lose it unless its owner
  moves it into a project they share.
- **Follow-up work:** CG-23 moves existing loose sketches out of Firebase.

## Revisit when

Members object to codegraph making a repo in their account.
