# GitHub access for organisations and build servers (CG-12)

**Question.** ADR 0045 makes a project repo on GitHub for each project, in
the owner's account or an organisation, and maps the four roles onto GitHub
permissions. ADR 0048 has each code repo's check read terms and ADRs from that
project repo at its rules commit, including on a build server. What does
GitHub let codegraph do, with the sign-in it has, in an organisation, on a
personal account, and on a build server?

**Answer, in short.**

1. In most organisations codegraph cannot see private repos, or make a repo,
   until an organisation owner approves it. A member can only ask.
2. **The role table in ADR 0045 does not work on a repo in a personal
   account.** There a collaborator can only have write. No read (so no
   Viewer), no admin (so no Co-owner), and only the owner can invite. It works
   as written only in an organisation.
3. For a build server, a read-only **deploy key** on the project repo, with
   its private half stored as a secret on the code repo, is the one route
   codegraph can set up by itself with the access it has. New organisations
   turn deploy keys off by default, so in an organisation the fallback is a
   GitHub App the organisation registers itself.

Every claim below cites the GitHub doc it came from. Where a doc does not say
something and this write-up infers it, it says so.

## What codegraph signs in with

`desktop/src/modules/github/api.ts` (line 81) starts GitHub's device flow with
`scope: 'repo read:user'`; the client ID comes from
`desktop/src/modules/machine/index.ts` (line 149), `Ov23lirLHKBZBwXJ44vf`.

That is an **OAuth App**, not a GitHub App. Evidence: it asks for scopes
(OAuth Apps use scopes; "OAuth apps can't use granular permissions", where
GitHub Apps have permissions set on the app instead —
[differences](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps)),
and OAuth App client IDs begin `Ov23`, GitHub App ones `Iv23` (a pattern seen
in the wild; GitHub does not document it). Confirm on
github.com/settings/developers.

`repo` gives full read and write to every repo the person can reach, private
included. That is enough for everything ADRs 0045 and 0048 ask, *once GitHub
lets the app in*. The limits below are not about scope; they are about
organisations and personal accounts.

## 1. Organisations that restrict OAuth Apps

From [About OAuth app access restrictions](https://docs.github.com/en/organizations/managing-oauth-access-to-your-organizations-data/about-oauth-app-access-restrictions):

- **On by default.** "When you create a new organization, OAuth app access
  restrictions are enabled by default." Owners can turn them off.
- **What codegraph sees before approval.** "API access to private
  organization resources is not available for unapproved OAuth apps", and it
  cannot make "privileged create, update, or delete actions on public
  organization resources." It applies to members *and* outside collaborators.
- **So, in practice** (inferred from the two rules above; the docs do not
  list endpoints):
  - the org's private repos are invisible: a code repo in it shows greyed out
    as if the person had no access, and a private project repo in it cannot be
    read;
  - `POST /orgs/{org}/repos` fails, so codegraph cannot make a project repo
    there;
  - public repos in the org can be read but not written (no pull requests,
    no invites).
  Codegraph should tell "the org has not approved codegraph" apart from "you
  have no access". The API answers both with 404/403; the app can tell by
  checking whether the person is an org member (`GET /user/memberships/orgs`)
  and whether the repo is private.
- **How a member asks.** The app must already be authorised on their own
  account. Then Settings → Applications → Authorized OAuth Apps → codegraph →
  "Request access" next to the org → "Request approval from owners"
  ([requesting approval](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-your-membership-in-organizations/requesting-organization-approval-for-oauth-apps)).
  GitHub's device-flow consent page also lists the person's orgs with a
  "Request" button. Owners are notified; only an owner approves. Codegraph can
  link the person straight to
  `https://github.com/settings/connections/applications/<client id>`.
- **Approval is all-or-nothing per org.** Once approved, codegraph has the
  full `repo` reach of every member into every repo of that org. An org that
  is careful may say no for that reason alone.

**Other org rules that can still stop codegraph after approval:**

- Owners can stop members making repos, or limit them to public ones
  ([restricting repo creation](https://docs.github.com/en/organizations/managing-organization-settings/restricting-repository-creation-in-your-organization)).
  Making a project repo then fails for anyone but an owner.
- Only org members can make an org repo ("The authenticated user must be a
  member of the organization" —
  [repos API](https://docs.github.com/en/rest/repos/repos?apiVersion=2022-11-28)).
  An outside collaborator cannot be a project's Owner in that org.
- Adding an outside collaborator to a private repo uses a paid seat unless the
  org is on the free plan
  ([outside collaborators](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization)).
  Every Viewer who is not in the org costs the org a seat.

**GitHub Apps** have the same gate in another shape: a member cannot install
one on the org, only request it; the owner is emailed and chooses which repos
([requesting a GitHub App](https://docs.github.com/en/apps/using-github-apps/requesting-a-github-app-from-your-organization-owner)).
The difference is that a GitHub App can be installed on *only* the project
repo and the code repos, with only the permissions it asks for, so an owner
is more likely to say yes. A GitHub App's user token is limited to what the
user can reach, what the app may do, and where it is installed
([on behalf of a user](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user)).
GitHub says "In general, GitHub Apps are preferred to OAuth apps."
Moving to one is not needed for CG-12, but it is the long-term fix for
cautious orgs (see open decisions).

## 2. Personal-account repos versus organisation repos

### Personal account: one level, write

From [permission levels for a personal account repository](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-user-account-settings/permission-levels-for-a-personal-account-repository):

- "A repository owned by a personal account has two permission levels: the
  repository owner and collaborators."
- "Collaborators can't have read-only access to repositories owned by a
  personal account."
- Only the owner can invite collaborators, manage deploy keys, manage
  webhooks, change visibility, archive or delete.

And the collaborators API's `permission` parameter is "Only valid on
organization-owned repositories"
([collaborators API](https://docs.github.com/en/rest/collaborators/collaborators?apiVersion=2022-11-28)).

**So against ADR 0045's table, on a personal-account project repo:**

| Role | ADR 0045 says | Personal account gives |
|---|---|---|
| Owner | admin + owner | owner. Works. |
| Co-owner | admin | **Not possible.** Write only; cannot invite or remove members, cannot set up the build server's key. |
| Collaborator | write | write. Works. |
| Viewer | read | **Not possible.** A "viewer" can push. Write is the only level. |

Read back, the roles cannot be told apart either: every collaborator comes
back as write. If codegraph kept which of the three a person is, it would be
keeping its own list again, the thing ADR 0045 set out to stop. And it would
not be enforced: a "viewer" could still push to the project repo with git.

### Organisation: the table works

Org repos have read, triage, write, maintain and admin, and admins can
manage collaborator and outside-collaborator access, deploy keys, transfer
and delete
([repository roles for an organization](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)).
ADR 0045's four roles map one to one. Two things to know:

- **Base permissions.** Owners set a base permission every member gets on the
  org's repos; the doc's default is Read
  ([base permissions](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/setting-base-permissions-for-an-organization)).
  Under "who is on the project is who GitHub lets in", every org member is at
  least a Viewer of every project in that org, without an invite. Codegraph
  should list direct collaborators and team members as "on the project" and
  show base-permission members apart (`affiliation=direct` on the
  collaborators list), or the member list of a project in a 300-person org is
  300 people.
- **Org owners are admin on every repo.** They show up as Co-owners of every
  project in the org whether invited or not.
- Inviting is limited to 50 invitations per repo per 24 hours, with no limit
  for org members on an org repo (collaborators API, above).

## 3. A build server reading the project repo at the rules commit

The check in CI must fetch the project repo at a fixed commit. The project
repo is usually private, and in a different repo from the one CI runs in.

### `GITHUB_TOKEN` cannot do it

The `GITHUB_TOKEN` "can only access resources within the workflow's
repository"; for anything more GitHub points to a GitHub App installation
token or a personal access token
([GitHub App in Actions](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow),
[automatic token](https://docs.github.com/en/actions/security-for-github-actions/security-guides/automatic-token-authentication)).

### The options

| Option | Reach | Can codegraph set it up alone, with `repo`? | Catches |
|---|---|---|---|
| **Deploy key** (read-only SSH key on the project repo; private half as a secret on the code repo) | one repo, read only | **Yes.** Make a key pair on the person's machine, `POST /repos/{owner}/{repo}/keys` with `read_only: true` on the project repo, then put the private half in the code repo's secrets (`PUT /repos/{owner}/{repo}/actions/secrets/{name}`, encrypted with the repo's public key using libsodium; needs `repo` and collaborator access). Never leaves the person's machine except to GitHub. | Only an **admin** (org) or the **owner** (personal) can add a deploy key. **New orgs block deploy keys by default**: "By default, new organizations are configured to disallow the creation of deploy keys in repositories" ([restricting deploy keys](https://docs.github.com/en/organizations/managing-organization-settings/restricting-deploy-keys-in-your-organization)). A key cannot be reused across repos, so one key per code repo, all on the project repo. No expiry; outlives the person who made it ([deploy keys](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)). |
| **GitHub App installation token** (`actions/create-github-app-token`) | repos the app is installed on, with its permissions; 1-hour tokens | **Partly.** The app's private key must be the org's own: codegraph cannot hand out its own app's key, which would open every install. The org can register its own app from a manifest codegraph supplies (one click, "Create GitHub App"; credentials come back via `POST /app-manifests/{code}/conversions` within an hour — [manifest flow](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest)), install it on the project repo, and codegraph stores the client ID and key as secrets. Registering an app on an org needs an org owner. | **Scope trap:** with no `owner`/`repositories` input the token "will be scoped to only the current repository" ([create-github-app-token](https://github.com/actions/create-github-app-token)), so the workflow must name the project repo in `repositories:`. GitHub's own recommended route over deploy keys. |
| **Fine-grained PAT** | chosen repos of one owner, Contents: read | **No.** Made only in GitHub's web page; no API creates one ([personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)). Codegraph could open the form pre-filled and then store the pasted token as a secret. | Tied to one person; stops when they leave. Orgs can require approval or block them. Expires (30 days by default). Back to "a token a person pastes in", which ADR 0017 removed. |
| **Classic PAT / the member's own OAuth token as a secret** | everything the person can reach | Technically yes. | Puts a person's full `repo` reach in CI. Do not. |
| **Machine user** | as a collaborator | No: bots cannot make accounts. | A second GitHub account to own; on personal repos it gets write. |

Secrets are not passed to workflows from forks or Dependabot
([using secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)),
whatever route is chosen. ADR 0048's "the check says it skipped the ontology
and checks the rest" covers those runs, and must not fail them.

### The workflow step

With a deploy key, the code repo's workflow checks out the project repo at
the commit its config names (sketch, not tested):

```yaml
- uses: actions/checkout@v4
  with:
    repository: acme/billing-project   # from codegraph.config.json "rules"
    ref: 4f1c2e9                       # the rules commit
    ssh-key: ${{ secrets.CODEGRAPH_PROJECT_REPO_KEY }}
    path: .codegraph/project
```

With a GitHub App, `create-github-app-token` with `repositories:
billing-project` first, then the same checkout with `token:` instead of
`ssh-key:`. Fetching by a commit that is not a branch tip works on GitHub,
since `actions/checkout` fetches by SHA.

## Recommendation

1. **Fix ADR 0045's roles before anything is built on them.** Either:
   - (a) **project repos for teams live in an organisation**; a personal
     account is allowed for a project of one, or one where everyone is a
     Collaborator, and codegraph says so when the owner picks an account
     (Co-owner and Viewer are greyed out with the reason); or
   - (b) on personal accounts, collapse to Owner + Collaborator and drop
     Viewer and Co-owner there.
   Recommended: (a), which is (b) shown honestly in the app. Do not keep
   the four roles in codegraph's own records on a personal repo: it brings
   back the second member list and is not enforced. A new ADR replacing
   that part of 0045 is needed.
2. **Make org approval a known, shown state**, not an error. When the owner
   picks an org and codegraph is not approved there, say so before trying to
   make the repo, with a button to the request page and a line for the person
   to send their org owner. Same greying for code repos in that org, with that
   reason instead of "you need adding to the repo".
3. **Build server: deploy key first, org-registered GitHub App second.**
   Setup tries the deploy key (owner or Co-owner of the project repo, codegraph
   does every step). If the org blocks deploy keys (the 422/403 tells it),
   setup says so and offers the GitHub App manifest route, which an org owner
   finishes. If the person is not an admin of the project repo, setup says
   who is. ADR 0048's "Setup gives it that, and says so where it cannot"
   holds; this is how.
4. **Member list in an org shows direct collaborators** (`affiliation=direct`
   plus teams), with org-wide access shown apart.
5. **Later, not now:** a codegraph GitHub App (device flow works for GitHub
   App user tokens) to replace the OAuth App, so an org installs codegraph on
   chosen repos instead of approving full `repo` reach. Worth a ticket.

## Decisions for the product owner

| # | Decision | Recommended |
|---|---|---|
| 1 | What happens to the four roles on a personal-account project repo, where GitHub has only owner + write? | Teams use an organisation; on a personal account only Owner and Collaborator exist, and the app says why. Record in a new ADR replacing that part of 0045. |
| 2 | Should project repos default to an organisation when the person belongs to one? | Yes, offer orgs first; personal account is allowed with the limits shown. |
| 3 | Build-server access route. | Deploy key, set up by codegraph; org-registered GitHub App when the org blocks deploy keys. No personal tokens in CI. |
| 4 | Are every org member (base permission) and every org owner "on the project"? | No: show direct collaborators and teams as the members; show org-wide access apart. Needs a line in the Member term. |
| 5 | Move sign-in from an OAuth App to a GitHub App? | Not for CG-12; file a ticket. It is what cautious orgs will ask for. |
