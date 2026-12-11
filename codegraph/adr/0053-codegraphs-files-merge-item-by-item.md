---
adr: 53
status: proposed
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-11 prototype)
area: git, merging
related: [ADR 0019, ADR 0046, ADR 0047, CG-11, CG-17, CG-19, desktop/docs/research/cg11-merge-prototype/README.md]
replaces: []
terms: [Sketch, Card, Wire, Arrangement, Annotation, Term, ADR, Pending changes, Starting commit, Host]
rules: []
---
# 53. Codegraph's files merge item by item

## Context

ADR 0047 says codegraph merges its own files item by item, and ADR 0046 that
a call catches up by replaying its pending changes onto a moved branch. The
CG-11 prototype tried both on real sketches, layouts, terms and ADRs. It
found what an item is for each kind of file, that catching up and merging are
the same three-way merge, and three places where ADR 0019's merge rules lose
work or a clean merge leaves a broken file.

## Decision

**Codegraph merges its files as a three-way merge of items, the same code for
a pull request and for catching a call up.** An item changed on one side
lands; changed on both sides, it goes to the person merging (the host, in a
call).

- **Items:** a sketch's cards and wires (field by field), layers and notes,
  by id; a layout's spots, by the card or wire they place; a term's fields;
  an ADR's head fields and title. Lists (avoid words, `related`,
  `settled by` and the like) merge as sets and never clash.
- **Prose** (a term's definition, an ADR's sections) merges by paragraph,
  each list bullet its own paragraph.
- **Layouts merge spot by spot.** A spot moved on both sides takes the side
  last worked on, without asking. This replaces ADR 0019's "the map takes the
  whole arrangement of whichever side was last worked on".
- **Removed notes stay removed.** A note removed on one side and changed on
  the other goes to the person merging. This replaces ADR 0019's "none are
  dropped".
- **Two branches adding the same ADR number:** the incoming one is renumbered
  to the next free number, and the references to it are fixed. Nobody is
  asked; the merge says so.
- **Broken references after a clean merge** (a wire to a removed card, a card
  whose parent is gone, a note pinned to nothing) go to the person merging as
  clashes, never dropped quietly.
- Bookkeeping fields (`updatedAt`, `from`, `head`, `merged`) are not items;
  git's history does their job.

## Alternatives

- **Whole layout from the side last worked on (ADR 0019, do nothing):** loses
  every move from the other side, and on catch-up throws away either the
  call's moves or the merged pull request's.
- **Prose by whole section:** clashed on two unrelated bullets in the
  prototype.
- **Prose by sentence:** lands more, but can stitch two edits into a meaning
  nobody wrote.
- **Drop dangling items quietly:** loses someone's work without telling them.

## Evidence

`desktop/docs/research/cg11-merge-prototype/`: every term round-trips byte for
byte; replaying pending changes onto a moved branch gave the same result and
clashes as the three-way merge, for all four kinds of file.

## Consequences

- **Good:** Nobody's change is lost to a merge without them seeing it.
- **Good:** Pending changes need hold only each item's id and new value.
- **Bad:** Two edits to one term's definition always go to a person, since
  each is one paragraph.
- **Bad:** A map card's id comes from its name, so renaming it in code leaves
  its spot behind; map wires have no id at all.
- **Follow-up work:** The merge reads ADRs as raw text: the check's
  `readAdr` drops repeated Consequences bullets (a separate bug).

## Revisit when

People settle layout clashes by hand often, or paragraph clashes on
definitions become a chore.
