---
adr: 3
status: accepted
date: 2026-11-02
replaces: [1]
terms: [Map, Looking at, Working copy, Software system]
---
# 3. The map shows the code where you are looking

## Context

Not recorded when the decision was made. It supersedes ADR 0001.

## Decision

The map is read from the code at one point: by default the live folder,
unsaved and uncommitted changes included, so a person can watch an agent build
in real time; or any branch or commit, picked per software system. Looking at
a branch or commit reads it straight out of git and never touches the folder.

## Alternatives

- **Switch the folder over:** The alternative was to switch the folder over, as `git checkout` does, which is simpler to read but would put a person's unsaved work at risk every time they looked around.

## Evidence

Not recorded when the decision was made.

## Consequences

- **Good:** a person can look at any branch or commit without their unsaved
  work being put at risk, and can watch an agent build in the live folder.

## Revisit when

Not recorded when the decision was made.
