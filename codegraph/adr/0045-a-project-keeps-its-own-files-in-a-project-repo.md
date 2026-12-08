---
adr: 45
status: accepted
date: 2026-12-02
deciders: [Jonathan Harris]
consulted: Claude, while weighing how far setting a project up on GitHub could be automated
area: projects, storage
related: [ADR 0006, ADR 0009, ADR 0016, ADR 0017, ADR 0019, ADR 0021, ADR 0036, ADR 0048]
replaces: [9]
terms: [Project repo, Project, Member, Owner, Co-owner, Collaborator, Viewer, Sketch, Annotation, Arrangement, Software system]
rules: []
---
# 45. A project keeps its own files in a project repo

## Context

A project's sketches, the notes drawn on its maps, where its cards sit, and
who is on it are kept by the app and online in Firebase (ADRs 0009, 0016,
0021). Its code, terms and ADRs are in its repos on GitHub. So the work that
says what a project *should* be lives in codegraph's own database, and the
work that says what it *is* lives on GitHub.

That has three costs. A project's drawings belong to codegraph's servers, not
to the people who made them. They have no history a person can read or
review, only codegraph's own revisions. And who is on a project is a second
list beside GitHub's, which already says who may open each repo (ADR 0018).

Every member already signs in with GitHub and grants the `repo` scope
(ADR 0017), which is enough to make a repo and invite people to it.

## Decision

**Each project has a project repo on GitHub: a repo of its own, holding
everything about the project that is not code.** Codegraph makes it when the
project is made, in the account or organisation the owner picks.

It holds:

- the project's sketches, and its top level's arrangement and notes;
- each map's arrangement and notes, kept per repo and branch as ADR 0019
  says, under that repo's name: `maps/<owner>/<repo>/<branch>/`;
- the ontology map: every term and ADR on the project, and its layout
  (ADR 0048 says how code repos are held to it).

**Who is on the project is who GitHub lets into the project repo.** Each
role is a GitHub permission on it:

| Role | GitHub permission |
|---|---|
| Owner | admin, and the repo's owner on GitHub |
| Co-owner | admin |
| Collaborator | write |
| Viewer | read |

Adding a member sends a GitHub invite, which they accept on GitHub. Removing
one takes them off the repo. Handing a project over is moving the repo to the
new owner on GitHub.

Linking a code repo to the project stays as ADR 0006 has it: the code repo
names the project in its own config. Codegraph opens that change as a pull
request on the code repo; it does not merge it.

## Alternatives

- **Keep it all in Firebase (do nothing):** works today and is live, but the
  project's drawings belong to codegraph's servers, have no history people can
  review, and keep a second list of members beside GitHub's.
- **Keep it in each code repo's `codegraph/` folder:** no extra repo, but a
  sketch that spans three systems has no single home, and every layout change
  becomes noise in a code repo's pull requests.
- **Keep terms and ADRs in the code repos:** a rule and its code land in one
  pull request, but shared and project-wide ones have no home. Weighed in
  ADR 0048.

## Evidence

GitHub's API makes a repo (`POST /user/repos`, `POST /orgs/{org}/repos`),
invites a collaborator (`PUT /repos/{owner}/{repo}/collaborators/{username}`)
and transfers a repo, all within the `repo` scope members already grant. An
organisation may have to approve codegraph's GitHub app before it can make
repos there.

## Consequences

- **Good:** The project belongs to its people, on GitHub, with git's history.
  It outlives codegraph.
- **Good:** One list of who is on a project, kept by GitHub. Firebase no
  longer needs its own access rules for projects.
- **Bad:** A new member is not on the project until they accept GitHub's
  invite. Codegraph can send it but never accept it.
- **Bad:** Every member, viewers too, needs a GitHub account (already so
  under ADR 0017), and an organisation's admin may need to approve codegraph
  first.
- **Bad:** Sketches are JSON in git. Git's own merge, line by line, would
  break them; codegraph must merge them itself (ADR 0047).
- **Follow-up work:** Where a loose sketch lives, now that sketches are in
  repos: perhaps a private repo of the member's own.
- **Follow-up work:** How codegraph finds a member's project repos: a GitHub
  topic on the repo, or a file at its root.
- **Follow-up work:** Moving existing projects out of Firebase into project
  repos.

## Revisit when

Members want to keep a project somewhere other than GitHub, or GitHub's
invite step loses projects their members.
