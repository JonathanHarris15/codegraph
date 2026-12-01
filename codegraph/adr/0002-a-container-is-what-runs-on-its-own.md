---
adr: 2
status: accepted
date: 2026-11-02
terms: [Container, Component, Shallow software system, Software system]
---
# 2. A container is what runs on its own

## Context

Not recorded when the decision was made.

## Decision

A container is C4's container: a part of a software system that runs on its
own — a browser app, a server, a database, a function, a command-line tool.
Modules, features, pages and triggers are kinds of component inside a
container, not containers themselves, and everything outside the project's
own repos is a shallow software system rather than an "external" container.

## Alternatives

- **The kinds of code as containers:** We considered making the containers the kinds of code (modules, features, UI, triggers, external, database), which is what codegraph read before. It is simpler and matches the old map, but it hides the one thing a newcomer most needs to see: that a repo ships a website, some cloud functions and a command-line tool as three separate things. It also gave outside services two homes.

## Evidence

Not recorded when the decision was made.

## Consequences

- **Bad:** The cost of C4's way is an extra level on small repos, which the
  canvas can pass straight through where a level holds only one card.

## Revisit when

Not recorded when the decision was made.
