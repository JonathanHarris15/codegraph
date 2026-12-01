---
adr: 40
status: accepted
date: 2026-11-30
terms: [Set up, Feature, Module, Container, Tag, Trigger]
---
# 40. The legacy codegraph is retired

## Context

Status when written: Accepted. Replaces the line in ADR 0037 that kept the legacy plugin as it
was, and the reason ADR 0039 gave for leaving it working. Finishes plan
checkpoint 5.

The repo held two codegraphs: `legacy/`, the first one, a Python plugin, and
`desktop/`, the app. Legacy did one job the app still leaned on: its check was
the only thing holding the app's own code to its layers. The app's files
carried legacy tags, and `desktop/CLAUDE.md` told every agent to run
`python ../legacy/codegraph.py . --check` before finishing.

The new check, in the `reader` module, holds every set-up repo to ADR 0008.
Next to legacy's it missed two things: a feature reaching another feature, and
a reach out of a container written in the code without a `wire to` tag.

## Decision

The legacy codegraph is deleted, and the app holds itself to the new one.

- **This repo is set up for codegraph** like any other repo: a
  `codegraph.config.json` at the root with three containers (the app, the MCP
  server, the files on disk), and the new tags in every file of `desktop/`.
- **The check runs in `npm test`.** `tests/self-check.test.ts` checks this
  repo with the real reader and fails on any mismatch. There is no separate
  step to remember, and nothing it needs outside `npm install`.
- **Two rules join the ones every set-up repo shares**, so the new check holds
  what legacy held:
  - a feature never reaches another feature; work two features share goes in a
    module;
  - only a module reaches outside its container, read from the code as well as
    the tags: importing a library for the disk, a process, the network or a
    database, calling `fetch`, or reading `process.env`.
- **The legacy plugin leaves the marketplace.** The app's clean-up (ADR 0039)
  still turns it off and uninstalls it for anyone who has it, and setup still
  clears it out of a repo; that code stays, since it acts on people's
  computers and repos, not on this folder.

How the app's own parts map onto the kinds, where legacy had kinds the new
model does not:

- A part of a page that only one page shows is part of that page, not a module.
- A part more than one page shows is a module. It acts on no feature: the page
  hands it the features it may call.
- The shell splits by what it does. The bridge and the MCP's entry start
  features when the window or an agent asks, so each is a trigger. Starting the
  window, the preload and the root render only start the program, so they are
  tooling.

### The option chosen

**Set the app up first, add the two rules to the shared check, then delete
legacy.** Chosen.

## Alternatives

- **Delete legacy now, set the app up later:** Quick, but leaves the app with
  no check of its layers until then.
- **Keep legacy only for its check:** Keeps a second model and a Python
  dependency alive for one job, and a check that passes when it cannot read.
- **Make the two new rules this repo's own, in an ADR's rules:** Leaves other
  set-up repos without them, though nothing about them is particular to this
  app: the glossary already says a feature gets its power from modules, and
  that only a module touches anything outside.

## Evidence

On legacy's check: That check was weaker than it looked. It needed `tree-sitter` in whatever
Python ran it, and without it read no TypeScript and reported no mismatches.
Nothing ran it for a person: no CI, no hook, nothing in `npm test`. And
keeping it meant keeping a second model, with its own words, beside the one
the app is built to.

## Consequences

- **Good:** `npm test` now fails when the app's code does not fit its tags, so a mismatch
  cannot land unnoticed.
- **Bad:** A repo set up before these rules may gain mismatches it did not have: a feature
  importing another, or a page or feature reaching outside without a tag. Each
  names what to move into a module.
- **Follow-up work:** The check still trusts tags for which module writes which store; legacy read
  SQL and Firestore calls for that, which the app's own stores (files on disk)
  never had. A rule for it can follow when a set-up repo needs it.

  The terms now live in `codegraph/terms/` and the look in `DESIGN.md` with its
  theme, UI blocks and live view (ADRs 0024, 0035). The ADRs are still in
  `docs/adr/`; moving them onto the template is its own piece of work. (Since done: they are in `codegraph/adr/`.)

## Revisit when

A set-up repo needs a rule for which module writes which store, read from the code rather than its tags (see Consequences).
