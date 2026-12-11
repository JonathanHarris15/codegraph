---
adr: 46
status: accepted
date: 2026-12-02
deciders: [Jonathan Harris]
consulted: Claude, while moving a project's files into a project repo
area: live work, storage
related: [ADR 0012, ADR 0018, ADR 0019, ADR 0025, ADR 0035, ADR 0045, ADR 0048, ADR 0053, ADR 0056, ADR 0057]
replaces: [21]
terms: [Call, Host, Pending changes, Starting commit, Project repo, Held, Member, Viewer, Sketch, Map, Ontology map, Dictionary]
rules: []
---
# 46. Live work happens in a call, and its host commits

## Context

ADR 0045 puts a project's sketches, notes and layouts in its project repo,
and its terms and ADRs already live in its code repos (ADR 0035). Members
still need to work together live: seeing each other's cursors, holding a card
while they move it, watching an agent draw (ADR 0025). Git cannot carry that.
A commit per stroke is absurd, and two members committing the same files at
once leaves both of them to sort out the clash.

Live work today covers sketches and maps. It should reach the ontology map
and the dictionary too, so two members can settle a term together.

If Firebase kept its own full copy of everything beside the repos, as it
does today, the two copies would have to be kept in step forever, and
"last to arrive wins" (ADR 0021) would decide clashes nobody saw.

## Decision

> **Changed by later ADRs:** ADR 0056 replaces "Working alone is a call of one"
> and the Offline section: a member working alone keeps their pending changes
> on their own computer and commits and pushes them; a call is started on
> purpose, and only a call's pending changes are online. ADR 0053 says how
> catching up replays them, item by item. ADR 0057 says how Firebase's rules
> follow what GitHub lets each member do in a call.

**Live work happens in a call. One member hosts it. Firebase holds only the
call's pending changes: what its members have changed since its starting
commits, item by item. The repos are the only full copy, and only the host
commits.**

### Starting a call

- The host pins the call to one branch of the project repo, at its current
  commit. That commit is the call's starting commit for the project repo, and
  only one call at a time may be pinned to a project repo branch.
- Each software system on the project is shown at a branch, its main line
  unless the host picks another. The host can switch a system to another
  branch during the call. Its pending changes in that repo move with it,
  replayed item by item onto the new branch; clashes go to the host.
- Working alone is a call of one, with yourself as host. There is no other
  way to change a project's files in codegraph.

### During the call

- Every member sees each repo at its starting commit with the call's pending
  changes laid over it, live: sketches, maps' notes and layouts, the ontology
  map and the dictionary.
- Any member may change what GitHub lets them write. A member with only read
  access to a repo sees its items but cannot change them, even though the
  host's own access could commit them. A viewer changes nothing (as now).
- Held works as now: one member at a time on a card, wire, note or field.
- Members' agents change things through codegraph, so their changes join the
  pending changes like anyone's.
- Each member moves around freely. "Follow the host" is a choice each member
  can turn on, not something the host forces.
- Code is not part of a call. A member's code changes stay in their own
  working copy, as git has them.

### Committing

- The host commits. Codegraph writes the pending changes into each repo's
  files, commits as the host, and credits each member whose changes went in
  (a `Co-authored-by` line for each). Those changes leave the pending changes,
  and the new commit becomes that repo's starting commit.
- Everything a call changes is in the project repo (ADRs 0045, 0048), so it
  all commits to the call's branch there. A new rule reaches code repos later,
  when their rules commits move (ADR 0048).
- When a branch moves under the call (someone merges a pull request), the
  host catches up: codegraph replays the pending changes onto the new commit
  item by item, and only items changed on both sides go to the host.

### When the host leaves

The pending changes are in Firebase, not on the host's computer. The host can
hand the call to another member. If the host drops off, the call waits; any
member with write access to the project repo can take it over.

### Offline

A member offline is in a call of one, whose pending changes wait on their
computer. On reconnecting, if no call is pinned to that branch, theirs goes
up as it was. If one is, codegraph offers to bring their changes into that
call, where its host settles clashes, or to put them on a new branch.

## Alternatives

- **Firebase keeps a full copy, last to arrive wins (ADR 0021, do nothing):**
  two copies to keep in step forever, and clashes settled by whoever was last,
  unseen.
- **Each member commits their own changes:** no host, but two members working
  together each resolve the same clashes in their own commits.
- **The pending changes live in the host's working copy:** simple, but they
  are lost if the host's computer drops off, and guests' changes would have
  to travel through the host's machine.
- **The host controls what everyone sees:** a shared view, but nobody can work
  on another part in parallel, which is most of a call's use.
- **Several calls on one project repo branch:** more freedom, but every commit
  after the first must catch up on the others. Left for later; catching up
  already does what it needs.

## Evidence

The app already keeps live presence and held cards in Firebase's Realtime
Database (`module cloud`). Pending changes keyed by item fit the same shape.

## Consequences

- **Good:** One full copy of everything, in git. Firebase holds only what is
  not yet saved and who is where.
- **Good:** Clashes are settled once, by one person, who can see both sides.
- **Good:** Live work reaches the ontology map and the dictionary.
- **Bad:** Nothing is in git until the host commits. A call that is never
  committed keeps its pending changes in Firebase indefinitely.
- **Bad:** Two calls on different project repo branches that change the same
  term meet when the second branch is merged, and that merge settles them
  (ADR 0047).
- **Bad:** A member can no longer change a project's files outside a call,
  even alone; a call of one has to be quick enough to start that nobody
  notices it.
- **Follow-up work:** The code's `Room` in `module cloud` names live presence,
  but the term Room is how much space an open card has. It becomes the call,
  and the code should be renamed.
- **Follow-up work:** How long uncommitted pending changes are kept, and
  whether codegraph reminds the host to commit.
- **Follow-up work:** Revisions (`list-revisions`, `restore-revision`) are
  replaced by git's history; ADR 0047 covers showing it.

## Revisit when

Members ask for two calls on one branch, or hosts lose work because a call
was never committed.
