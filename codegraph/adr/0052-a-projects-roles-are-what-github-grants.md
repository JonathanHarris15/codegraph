---
adr: 52
status: accepted
date: 2026-12-10
deciders: [Jonathan Harris]
consulted: Claude, while planning CG-E-2 (CG-12 research)
area: projects, members, github
related: [ADR 0018, ADR 0045, CG-12, CG-14, desktop/docs/research/github-access-orgs-and-build-servers.md]
replaces: []
terms: [Member, Owner, Co-owner, Collaborator, Viewer, Project repo]
rules: []
---
# 52. A project's roles are what GitHub grants on its repo

## Context

ADR 0045 maps four roles to GitHub permissions on the project repo: Owner
admin and owner, Co-owner admin, Collaborator write, Viewer read. The CG-12
research found that this only holds for a repo in an organisation. On a repo
in a personal account GitHub has only the owner and collaborators with write:
no read-only, no admin. And in an organisation, people reach a repo without an
invite, through the organisation's base permission or as its owners.

Most projects are expected to live in personal accounts.

## Decision

**Codegraph offers exactly the roles GitHub can grant on the project repo,
and everyone GitHub lets in is a member.**

- In a personal account: Owner and Collaborator. Co-owner and Viewer are not
  offered, with the reason shown.
- In an organisation: all four roles, mapped as ADR 0045 says.
- A member is anyone GitHub lets read the project repo, however they got in:
  invited, through a team, the organisation's base permission, or as its
  owner. Each shows with the role their access amounts to.

This replaces the role table of ADR 0045 where it would claim a role GitHub
cannot enforce; the rest of ADR 0045 stands.

## Alternatives

- **Codegraph enforces Viewer itself on personal repos:** GitHub would still
  let the viewer push, and codegraph would keep a second list of roles beside
  GitHub's, which ADR 0045 removes.
- **Project repos must be in an organisation:** the four roles hold, but most
  people would need an organisation to use codegraph.
- **Only invited people are members, the rest listed apart:** closer to what
  "on the project" means in a big organisation, but a second notion of member
  beside GitHub's.

## Evidence

`desktop/docs/research/github-access-orgs-and-build-servers.md`, citing
GitHub's docs: collaborators on a personal-account repo "can't have read-only
access"; the collaborators API's `permission` is only valid on
organisation-owned repos.

## Consequences

- **Good:** What codegraph shows is what GitHub enforces.
- **Bad:** A personal project cannot have a viewer: everyone on it can change
  it.
- **Bad:** A project in a large organisation with base permission Read lists
  every member of the organisation.
- **Follow-up work:** CG-14 reads roles from GitHub's permission on the repo,
  and offers only the ones the repo's owner type allows.

## Revisit when

GitHub adds read-only collaborators to personal repos, or members of large
organisations find the member list useless.
