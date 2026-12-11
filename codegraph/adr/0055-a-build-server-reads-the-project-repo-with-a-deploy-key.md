---
adr: 55
status: accepted
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-12 research)
area: check, github
related: [ADR 0048, CG-12, CG-21, desktop/docs/research/github-access-orgs-and-build-servers.md]
replaces: []
terms: [Rules commit, Project repo]
rules: []
---
# 55. A build server reads the project repo with a deploy key

## Context

Under ADR 0048 the check of a code repo reads the project repo at its rules
commit. On a build server that is a second, usually private repo, and the
token GitHub gives a workflow reaches only the repo it runs in.

## Decision

**Codegraph sets the build server up with a read-only deploy key on the
project repo.** It makes the key pair, adds the public half to the project
repo, and stores the private half as an encrypted Actions secret on the code
repo. Where the project repo's organisation blocks deploy keys, setup walks
the person through registering a GitHub App for the organisation instead,
and says who must act. Where neither is set up, and on runs that get no
secrets (forks, Dependabot), the check skips the ontology and says so.

## Alternatives

- **A GitHub App the organisation registers, only:** works everywhere, but
  always needs an organisation owner, and personal projects have none.
- **A personal access token:** tied to one person, expires, and cannot be
  made through the API.
- **No check on build servers:** the ontology would be held only in the app.

## Evidence

`desktop/docs/research/github-access-orgs-and-build-servers.md`: deploy keys
and Actions secrets can be made with the `repo` scope members already grant;
new organisations block deploy keys by default.

## Consequences

- **Good:** Personal projects and most small organisations need nobody else.
- **Bad:** Only the project repo's owner or an admin can add the key.
- **Follow-up work:** CG-21's setup step.

## Revisit when

Codegraph signs in as a GitHub App, which could give build servers a token of
its own.
