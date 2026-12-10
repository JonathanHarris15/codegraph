---
adr: 56
status: proposed
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-15)
area: live work, storage
related: [ADR 0046, ADR 0047, ADR 0051, CG-15, CG-16, CG-22]
replaces: []
terms: [Call, Host, Pending changes, Starting commit, Working copy, Member]
rules: []
---
# 56. Working alone stays on your computer; a call is started on purpose

## Context

ADR 0046 made every change to a project's files happen in a call: working
alone was a call of one, its pending changes kept in Firebase, so that a
member could be joined at any moment. That puts every keystroke of solo work
online, makes Firebase part of working alone, and treats being offline as a
special case.

Nobody can see another member's uncommitted work unless they are in a call
with them, so keeping solo work online buys nothing.

## Decision

**A member working alone keeps their pending changes on their own computer,
and commits and pushes them themselves. A call is something members start
on purpose, to work together; only a call's pending changes are kept online.**

- Working alone: changes wait on the member's computer, surviving a restart,
  measured against their own starting commit. Nobody else sees them.
  **Commit** and **Push** are two actions, as git has them: a member may
  commit several times, then push.
- Starting a call: a member starts one on a branch; others join it (any
  member, straight in). The starter's uncommitted changes on that branch
  become the call's first pending changes, credited to them.
- Leaving or dropping out of a call: changes made while out of it wait on the
  member's computer as their own; on rejoining, codegraph offers to bring them
  into the call, where the host settles clashes, or to put them on a new
  branch.
- Everything else in ADR 0046 about calls stands: one call per project repo
  branch, the host commits and credits each member, catches up, and hands
  over.

This replaces ADR 0046's "Working alone is a call of one. There is no other
way to change a project's files in codegraph." and its Offline section.

## Alternatives

- **Working alone is a call of one (ADR 0046, do nothing):** anyone could
  join at any moment, but all solo work goes online, and offline work is a
  special case.
- **One button that commits and pushes:** simpler, but a member could not
  commit several times before sharing.
- **A started call ignores the starter's uncommitted changes:** a clean call,
  but the usual reason to start one is to show what you are doing.

## Evidence

The prototype for ADR 0053 showed pending changes are a set of item changes
against a starting commit, wherever they are kept: the same code serves a
member's own and a call's.

## Consequences

- **Good:** Working alone needs no Firebase, and offline is just working
  alone.
- **Good:** Firebase holds only what members share live.
- **Bad:** A member's uncommitted work is on one computer: lost with it, and
  not on their other computers.
- **Bad:** Members see the words commit and push.
- **Follow-up work:** CG-15 builds working alone; CG-16 builds starting and
  joining calls and rejoining after dropping out, which takes in CG-22.

## Revisit when

Members lose uncommitted work with a computer, or ask to join someone working
alone.
