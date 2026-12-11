---
adr: 47
status: accepted
date: 2026-12-02
deciders: [Jonathan Harris]
consulted: Claude, while moving a project's files into a project repo
area: git, projects
related: [ADR 0007, ADR 0019, ADR 0035, ADR 0045, ADR 0046, ADR 0053]
replaces: []
terms: [Call, Host, Pending changes, Starting commit, Project repo, Sketch, Proposal, Working copy, GitHub copy]
rules: []
---
# 47. Codegraph does git itself

## Context

Under ADRs 0045 and 0046 a project's own files live in git, and a call's
host commits them. Members will need to make branches, read a branch's
history, see what changed, open pull requests and merge them, all for files
they never edit by hand.

Two things stop them doing that in git's usual tools:

- **Git merges line by line.** A sketch is JSON, so two members moving
  different cards clash on brackets and commas, and a "clean" merge can
  leave a file that is not a sketch at all.
- **GitHub's merge button cannot be taught otherwise.** A custom merge
  driver only runs on a computer that has it set up, never on github.com.

A line-by-line diff of a sketch says nothing a person can use either.

## Decision

> **Proposed change:** ADR 0053 settles how the merge below works, item by
> item for each kind of file, and that catching a call up uses the same merge.
> Layouts merge spot by spot rather than whole, so this section's reliance on
> ADR 0019 for layouts no longer holds once ADR 0053 is accepted.

**Codegraph has its own git tools, and it alone merges codegraph's files.**
In the app, a member can:

- **Make a branch** of any repo on the project, and switch a call to it
  (the host).
- **See history:** each branch's commits as a tree, who made them and who
  was credited.
- **See a diff** of any commit, branch or the call's pending changes. For
  codegraph's own files it is item by item ("card *Billing* moved", "term
  *Garment*: avoid gains *piece*"); for code it is lines, as git has them.
- **Open a pull request**, and see its state and checks.
- **Merge a pull request.**

Each is done with the member's own GitHub access. A tool that changes the
branch a call is pinned to is the host's.

### Merging

When a pull request changes none of codegraph's files, or changes them with
no item changed on both sides, codegraph merges it through GitHub.

When an item was changed on both sides, codegraph merges codegraph's files
itself, item by item by id, and shows the member merging only the items
changed on both sides to settle. It commits the merge and pushes it; code
files are merged as git does. Arrangements and notes follow ADR 0019: a
layout is taken whole from the side last worked on, and notes are added
together.

A codegraph file merged outside codegraph, on github.com or by hand, is read
as it is. If it is not valid, the check says so and names the file.

## Alternatives

- **Do nothing: people use git, GitHub and their editor:** they would merge
  JSON by line and break sketches, and read diffs of numbers nobody can
  picture.
- **A custom git merge driver set up on each computer:** git would merge
  sketches properly, but only where the driver is set up, never on
  github.com, and a merge there would still break them.
- **Split each sketch into one file per item:** git's own merge would clash
  less, but still clash on items both sides changed, and a sketch becomes
  hundreds of files.
- **Only the tools a call needs (commit, catch up):** smaller, but members
  would still go to GitHub to branch, review and merge, and break sketches
  doing it.

## Evidence

The app already clones and fetches through `module repo`, signs in to GitHub
through `module github`, and reads branches for `feature choose-branch`.
GitHub's API covers pull requests, their checks and merging within the
`repo` scope members already grant.

## Consequences

- **Good:** Members never touch a codegraph file in git's terms, and never
  see one broken by a merge.
- **Good:** A diff of a sketch says what changed in words a person uses.
- **Bad:** Codegraph now owns a merge for its files, and must keep it right
  as those files change shape.
- **Bad:** A member who merges on github.com can still break a sketch;
  codegraph can only find it afterwards.
- **Follow-up work:** Each tool is a feature using `module github` and
  `module repo`; pages hand to them, as everywhere.
- **Follow-up work:** Whether the commit tree shows every repo on the project
  together, or one at a time.

## Revisit when

GitHub lets a repo define how a file type is merged on github.com, or most
merges of codegraph files happen outside codegraph.
