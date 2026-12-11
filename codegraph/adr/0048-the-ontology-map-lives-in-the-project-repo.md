---
adr: 48
status: accepted
date: 2026-12-08
deciders: [Jonathan Harris]
consulted: Claude, while moving a project's files into a project repo
area: ontology map, check
related: [ADR 0006, ADR 0035, ADR 0036, ADR 0045, ADR 0046, ADR 0047, ADR 0049, ADR 0054, ADR 0055]
replaces: [36]
terms: [Project repo, Rules commit, Ontology map, Dictionary, Term, ADR, Rule, Software system, Project]
rules: []
---
# 48. The ontology map lives in the project repo

## Context

ADR 0035 put each repo's terms and ADRs in its own `codegraph/` folder, so a
new rule and the code that keeps it land in one pull request. ADR 0036 then
had to invent borrowing, pinned copies and defining repos, because a term two
repos use can only live in one of them. And decisions that cover the whole
project, or rules between two systems, have no repo of their own at all.

ADR 0045 gives each project a repo for everything that is not code. The
ontology map is not code: it says what the code may be. Keeping it in one
place, edited live in a call (ADR 0046), is simpler than spreading it across
every code repo and stitching it back together.

The cost is the reason ADR 0035 chose the code repo: a rule in one repo and
the code that keeps it in another cannot be merged in one step. Codegraph can
pay that cost itself, because it already makes branches, opens pull requests
and writes code (ADR 0047).

## Decision

> **Changed by later ADRs:** ADR 0054 replaces the bullet below that says
> codegraph moves rules commits itself: a rules commit moves only when a
> member presses a button, and codegraph hands code fixes to the member's
> agent rather than writing them. ADR 0055 says how a build server gets read
> access (a deploy key). ADR 0049 says how a code repo finds its system's
> `terms/<system>/` folder (the project repo's config lists each system).

**A project's terms and ADRs all live in its project repo. Each code repo
names the commit of the project repo it is checked against, and moving that
commit is how a rule reaches it.**

### Where things go

```
project repo
  codegraph/
    adr/                  every ADR on the project, numbered once
    terms/                terms the whole project uses
    terms/<system>/       terms of one software system
```

A term belongs to the whole project unless it is written in a system's
folder. Two systems may still each mean something different by one word,
each in its own folder. There is no borrowing and no copy.

### How a code repo is held to it

A code repo's `codegraph.config.json` names the project repo and the commit
its check reads, its rules commit:

```json
{
  "projects": ["billing"],
  "rules": "acme/billing-project @ 4f1c2e9"
}
```

- The check of a code repo reads the terms and ADRs at its rules commit, and
  nothing newer.
- A new rule is merged in the project repo first. It reaches a code repo when
  that repo's rules commit moves past it, in the same pull request as the code
  that keeps it. So the rule and its code still land together, in the code
  repo, and `main` never fails between them.
- Codegraph moves rules commits itself. When the project repo's main line
  gains a rule, codegraph opens a pull request on each code repo it reaches,
  moving its rules commit and, where the code breaks the rule, writing the
  change that keeps it. A person reviews and merges it like any other.
- A repo serves several projects (ADR 0006) but is held to the rules of only
  one project repo: the one its config names.

### Where the check runs

- In the app and the MCP, codegraph reads the project repo through the
  member's own GitHub access, or a working copy where one is linked.
- On a build server, the check needs read access to the project repo. Setup
  gives it that, and says so where it cannot.
- Where the project repo cannot be read, the check says it skipped the
  ontology and checks the rest.

## Alternatives

- **Each code repo keeps its own (ADR 0035, do nothing):** a rule and its
  code land in one pull request, but shared terms need borrowing (ADR 0036)
  and project-wide decisions have no home.
- **Only project-wide terms and ADRs in the project repo:** each kind has a
  natural home, but the dictionary is split between two places and someone
  must decide, for every term, which one it belongs in.
- **Code repos always read the project repo's main line:** no rules commit to
  move, but a rule merged there fails every code repo's `main` at once,
  before the code that keeps it exists.

## Evidence

ADR 0036's borrowing already pins a term to a commit of another repo with
`borrowed from: <repo> @ <commit>`. A rules commit is the same idea, for the
whole ontology map at once.

## Consequences

- **Good:** One dictionary, in one repo, edited live in a call. No borrowed
  copies, no defining repos, nothing to keep in step by hand.
- **Good:** Decisions about the whole project, and rules between systems,
  have a home.
- **Good:** A rule still reaches each code repo in one reviewed pull request,
  beside the code that keeps it.
- **Bad:** Every rule takes two merges: once in the project repo, once in
  each code repo it reaches. Codegraph opens the second, but someone still
  reviews it.
- **Bad:** Someone who opens a code repo without codegraph no longer sees its
  terms there. The config and the context file point at the project repo.
- **Bad:** A build server needs access to a second repo to check the first.
- **Follow-up work:** Moving each set-up repo's `codegraph/` folder into its
  project's repo, renumbering ADRs that clash, and turning borrowed copies back
  into the one term. This repo is first.
- **Follow-up work:** ADR 0035's file format stands; only where the files live
  changes. Setup must say so.
- **Follow-up work:** The terms Borrowed term and Defining repo, and the
  `borrow` tool, go once nothing uses them.

## Revisit when

Reviewing the rules-commit pull requests becomes a chore people skip, or
code repos often need rules the project repo's main line does not have yet.
