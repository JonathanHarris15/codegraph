# Hidden lifecycles (CG-11.12)

**Question.** A record whose status is spread over two or more flags, such as
`completedAt` and `skippedAt`, has a lifecycle nobody wrote down. Can codegraph
find these, and should the reader do it or an agent?

**Answer.** An agent. On two real repos the agent found nine high-confidence
hidden lifecycles and fields that shadow a status, each with where it is
written and read together. The reader's syntax scan found two real ones in
eighteen candidates, and none of the best. Setup now asks the agent to look
for them and list them for the person (setup 0.8.0, step 2c). Nothing is
added to the reader.

## How it was tried

**The reader's way**, as a throwaway script: every object literal in the
repo's own code that sets two or more flag-like fields together (true or
false values, or a date field such as `archivedAt` set to a time or null),
grouped by which flags appear together.

**The agent's way**: an agent per repo, asked to find stored records whose
status is held in two or more fields that act as one, with where each is
written and read together, how sure it is, and what it rejected.

| Repo | Reader: groups found | Reader: real | Agent: found | Agent: high confidence |
| --- | --- | --- | --- | --- |
| Wardrobe backend | 0 | 0 | 8 | 5 |
| Mosaic | 18 | 2 | 6 | 4 |

## What the agent found, checked

Wardrobe (`functions/src/`):

- **A failed garment is two statuses.** `images` is null until the cutout is
  kept, so a failed garment with no images failed while cutting, and one with
  images failed while tagging. `sendBackToTagging` decides where a retry
  starts from it (`garments-manager/index.ts`, `current.images ? "tagging" :
  "cutting"`). The lifecycle written in CG-11.10 shows this honestly, as
  one move that lands in tagging or cutting, but `failed` is really two.
- **Fields that shadow the status.** `failure` is set exactly when status is
  failed, and the described fields (`slot`, `type`, `colors`...) exactly in
  staged and merged. The schema already enforces both.
- **An outfit is the day's outfit or replaced**, with no field for it: the
  newest for its date and style guide is current, and actions on an older one
  are refused (`outfits-manager/index.ts`).
- **An outfit's `status` and `locked` repeat its events**, stored twice.

Mosaic:

- **Shepherding tasks**: `completedAt` and `skippedAt`, and `stoppedOn` on a
  repeating task, add up to open, overdue, done, skipped and stopped
  (`functions/shared/tasks-core.js` `stateOf`). Every write clears the other
  field by hand, and reopening does not clear `skippedAt`.
- **Forms**: `published`, `closed` and `closingDate` add up to draft, open and
  closed (`forms-core.js` `isClosed`, `answerability`). A form can be stored
  closed but never published.
- **A repeating event's dates**: `cancelled` and `movedTo` both mean "not
  happening" (`events-occurrence-core.js` `notHappening`); nothing stops a
  date from being both.
- **Prayer requests**: four fields walked in a fixed order decide what to send
  next: not asked, asked, reminded, answered.
- Fairly likely: **membership** stores `stage` and an `inactive` flag, though
  the picker offers inactive as a stage, so a member can also be inactive.

The reader's two real finds were the tasks and the notification log
(`accepted` + `sent`), which the agent rated borderline: each row is written
once, so it never changes. Its other sixteen were noise: date formats
(`longDate` + `shortDate`), a page's own flags (`canEdit` + `isSubmitting`),
and `createdAt` beside any other date.

## Why the reader loses

The flags of a hidden lifecycle are rarely written together. A task is made
with `completedAt: null`, and `skippedAt` is set in another function; an
occurrence is cancelled in one place and moved in another; a garment's
`images` is filled by one move and read by another. What ties them is the
code that reads them together to decide something (`stateOf`, `isClosed`,
`notHappening`), and seeing that is reading for meaning, not syntax. The
reader's scan finds flags that sit side by side, which is mostly noise.

## What changed

- Setup step 2c tells the agent to look for hidden lifecycles and fields
  that shadow a status, and to list them for the person as changes worth
  sketching, never to change the data.
- Nothing is added to the reader or the check.
