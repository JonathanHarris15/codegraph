---
adr: 5
status: accepted
date: 2026-11-02
terms: [Map, Code]
---
# 5. The reader is written again, in TypeScript

## Context

Not recorded when the decision was made.

## Decision

The part of codegraph that reads code into a map is written afresh in
TypeScript inside the app, using the Python reader in `legacy/` as a guide to
the hard cases it learned rather than calling it.

## Alternatives

- **Call the Python reader:** Calling the Python reader would put a map on screen sooner. But it reads the old levels, not C4's, so it would have to be bent to fit; and every person using the app would need Python installed beside it.

## Evidence

Not recorded when the decision was made.

## Consequences

- **Good:** One install and a reader built for the new levels are worth the
  slower start.
- **Bad:** a map reaches the screen later than it would by calling the Python
  reader.

## Revisit when

Not recorded when the decision was made.
