---
adr: 49
status: accepted
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-10)
area: projects, github
related: [ADR 0045, CG-10, CG-13]
replaces: []
terms: [Project repo, Project, Member]
rules: []
---
# 49. A project repo is found by its topic and its config

## Context

Under ADR 0045 a person's projects are the project repos GitHub lets them
read, so the home screen's list must come from GitHub, not Firebase. A person
may read hundreds of repos. Codegraph needs a cheap way to pick out the
project repos among them, and a sure one: a repo that only looks like a
project repo must not show up as a broken project.

## Decision

**Codegraph marks a project repo two ways when it makes one: the GitHub
topic `codegraph-project`, and a `codegraph.config.json` at its root naming
the project.** To list a person's projects it lists the repos they can read,
keeps those with the topic, and reads each one's root config. A repo with the
topic but no valid config is left out. The root config is the truth: the
project's name and short name are read from it, never from the topic or the
repo's name.

The root config also lists the project's software systems, each with its
id and its GitHub repo. A system's terms live in `terms/<id>/`, and the check
of a code repo finds its system by matching its own GitHub address against
this list. Code repos do not name their system themselves.

## Alternatives

- **Topic only:** one request finds them all, but anyone can add a topic on
  github.com, and the project's name would have to live in the repo's name or
  description.
- **Root file only:** sure, but one request per readable repo, slow for people
  in large organisations.
- **Keep the list in Firebase (do nothing):** a second list of who is on what
  beside GitHub's, which ADR 0045 removes.

## Evidence

GitHub returns each repo's topics in the repo list itself (`GET /user/repos`),
so the topic costs no extra request. The root file costs one read per project
repo, not per readable repo.

## Consequences

- **Good:** One request finds candidates; the config decides.
- **Good:** A project repo moved or renamed on GitHub is still found.
- **Bad:** Someone who removes the topic on github.com hides the project from
  everyone's list until it is put back.
- **Follow-up work:** CG-13 sets both when it makes the repo, and writes each
  linked system into the config; CG-20 and CG-21 read it.

## Revisit when

GitHub offers a cheaper way to find repos by a file, or people lose projects
because the topic was removed.
