---
adr: 43
status: proposed
date: 2026-12-01
deciders: [Jonathan Harris]
consulted: Claude, while designing entities on Wardrobe's garment
area: reader, check, ontology map
related: [ADR 0008, ADR 0020, ADR 0023, ADR 0038, plan checkpoint 11]
replaces: []
terms: [Entity, Lifecycle, Status, Move, Term, Store, Module, Feature, Trigger, Page, Ontology graph, Dictionary, Sketch, Proposal]
rules: []
---
# 43. An entity is a term with a lifecycle

## Context

Some of an app's things change over time, in a set way. In Wardrobe a garment
is cut from a photo, then tagged, then staged, or it fails and is sent back.
Codegraph cannot show that today. The term Garment says what a garment is, its
store's card shows the `status` field, and the features that change it are
cards on the map, but nothing ties them together or says which status follows
which.

So the lifecycle lives only in the code, spread across a module, several
features and the triggers that start them. Nobody can see it, design it before
it is built, or be told when the code breaks it. Lifecycles kept in scattered
flags, or decided outside the module that keeps the store, go unnoticed.

The work in this session also made a feature's job clearer. A feature is the
entry point of one ask a person or outside system can make, and may use several
modules. A trigger or a page only hands the ask over. That rule is now in the
check (setup 0.7.0), and it is what makes a lifecycle's moves findable: each one
is set off by a named feature.

## Decision

An **entity** is a term whose records have a **lifecycle**: the **statuses** a
record can be in, the field that holds the status, and the **moves** between
them. It is written in the term's own file, so a term becomes an entity by
gaining a lifecycle, and the ontology graph shows it as a third kind of node.

- **In the file.** The term's YAML head gains a `lifecycle` block: the field,
  each status with one sentence, and each move with where it goes from and to.
  `new` stands for a record not yet made. A status nothing moves out of is
  marked as an end.
- **One lifecycle per store**, owned by the module that keeps the store, which
  is already the only one that writes it (ADR 0023).
- **In the code.** Each move is a function in that module, tagged where it is
  written: `// codegraph: move saveTags tagging -> staged`. What sets a move off
  is read from the map: the features that call it, and the triggers and pages
  that start those features. Nothing else is tagged.
- **The check** reports a move tag outside the keeping module, a move tag the
  lifecycle does not list or that names a status it does not have, a status
  nothing moves into, and a status nothing moves out of that is not an end. A
  move the lifecycle lists but the code does not tag is shown as not built, and
  is not a fault, so an entity can be written before its code.
- **The entity view.** Clicking an entity on the ontology graph takes the rest
  of the graph away entirely, and the entity blooms out where it sits into its
  statuses and moves, on the graph itself, each move labelled with what sets it
  off. Its dictionary entry opens on the right. On the left, a small map of the
  whole architecture shows the entity's cards in colour, the rest in grey: its
  store, its module, the features, triggers and pages that move it, and the
  ones that only read it. Picking a status, a move or a card lights what it
  runs through, in all three.
- **Changing the store** from an entity opens a sketch with the store on it,
  since a proposal only comes from a sketch (ADR 0020).

## Alternatives

- **A separate `codegraph/entities/` folder:** two files to keep in step for one
  word, and every term-reading part of the app would need a second reader. A
  lifecycle on the term keeps one file per word.
- **Read lifecycles from the code alone, with no file:** finds what is built
  but cannot hold a lifecycle that is designed and not yet built, and has no
  place for each status's sentence.
- **Tag every place that writes the status field:** many tags, and they follow
  the writes, not the decisions. One tag per move, in the one module that may
  write, says the same thing with fewer marks.
- **Call it a state machine, with states:** "State" is already a UI block's
  situation (loading, empty), and "state machine" reads as code, not as the
  app's own words.
- **Do nothing:** lifecycles stay unseen, and hidden ones keep growing.

## Evidence

- Wardrobe's garment, worked by hand: five statuses (cutting, tagging, failed,
  staged, merged) and seven moves. One status, merged, is read by `fillsSlot`
  but nothing moves a garment into it. That is the kind of fault the check is
  meant to find.
- Mockups of the dictionary entry and the three-pane entity view, built on
  Wardrobe's map after its API calls were split into one feature each
  (wardrobe-backend PR 34).

## Consequences

- **Good:** a lifecycle can be seen, designed first and handed to an agent to
  build, and checked. A term's existing parts (meaning, avoid words, store,
  links) carry over unchanged.
- **Good:** with only the keeping module able to move a record, a status
  decided in a page or feature becomes a finding, which keeps pages and
  triggers thin.
- **Bad:** one more tag for setup to write and for people to keep true. A move
  done without its tag goes unseen until something reads the status it sets.
- **Bad:** "Entity" leaves Store's avoid list. The two are close: a store holds
  an entity's records, and only some stores' records are entities.
- **Follow-up work:** the plan's checkpoint 11. Two more findings need their own
  work before they can be promised: a status compared outside its keeping
  module, and two or more flags acting as one hidden status.

## Revisit when

A real lifecycle does not fit one field in one store: a record whose status
spans two stores, two independent statuses on one record, or a move that must
change two entities at once.
