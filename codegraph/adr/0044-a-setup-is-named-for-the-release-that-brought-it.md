---
adr: 44
status: accepted
date: 2026-12-01
deciders: [Jonathan Harris]
consulted: Claude, after releasing 0.7.0 with setup 0.8.0
area: setup, projects page
related: [ADR 0037, ADR 0039]
replaces: []
terms: []
rules: []
---
# 44. A setup is named for the release that brought it

## Context

ADR 0039 gave setup a version of its own, written into a repo's
`codegraph.config.json` as `"setup"`, that moved only when what setup asks of
a repo changed. It counted apart from the app's version, and the two drifted:
app 0.7.0 gives setup 0.8.0. Two numbers that look alike and mean different
things invite mixing them up, and the gap between them hid a real question.

A setup's rules live in the app: its instructions and its check ship in each
release. So a setup never arrives without a release, and a repo set up for a
setup needs an app at least as new as the release that brought it. With its
own count, nothing said which app that was. A repo set up by a newer app
showed as set up on an older one, whose check did not know its rules.

## Decision

**A setup is named for the release that brought it.** `SETUP` is the version
of the last release that changed what setup asks of a repo, and a repo's
`"setup"` names that release. A release that changes no setup leaves `SETUP`
where it was, so a bug-fix release marks no repo behind, as in ADR 0039.

- A repo whose setup is older than `SETUP`, or says none, is **set up by an
  older codegraph**, as before.
- A repo whose setup is newer than `SETUP` is **set up by a newer
  codegraph**: this app does not know that setup's rules, and its row says to
  update the app.

The setups written before this (0.6.0 in app 0.6.1; 0.7.0 and 0.8.0, both in
app 0.7.0) become 0.7.0, the release that brings this decision's first setup.
Codegraph's and Wardrobe's configs are rewritten to it. A repo still saying
0.6.0 stays older, which it is.

## Alternatives

- **Setup bound to every release:** `SETUP` is the app's version. One number,
  but every bug-fix release would mark every repo behind and ask for setup
  again. Rejected.
- **Keep setup's own count:** no change, but two numbers to tell apart, and no
  way to say a repo needs a newer app. Rejected.
- **Named for the release that brought it:** one number line, no false alarms,
  and a repo says which app it needs. Chosen.

## Evidence

App 0.7.0 shipped with setup 0.8.0, and Wardrobe, set up for 0.8.0, showed as
set up on app 0.6.1, whose check did not know its move tags.

## Consequences

- **Good:** One number line. "Set up for 0.7.0" means "needs codegraph 0.7.0 or
  newer", and a repo set up by a newer app says so on an older one. The rest of
  ADR 0039 stands; this replaces only how the setup is numbered.
- **Bad:** Changing setup means setting `SETUP` to the version of the release it
  will ship in, before that release is made. Until then the branch's own
  version is older than its `SETUP`, which is harmless: repos are compared
  with `SETUP`, never with the app's version.

## Revisit when

Setup changes often enough between releases that naming each one for its
release is a nuisance, or a repo needs two setups at once.
