# A status decided outside its module (CG-11.11)

**Question.** Can the reader find a status compared by a feature or page, such
as `status === 'staged'`, reliably across the languages it reads, or is that
an agent's job?

**Answer.** Both, split by what each is good at. The reader can *find* the
comparisons in TypeScript and JavaScript cheaply and with good recall, once an
entity's lifecycle names the field and its statuses. It cannot *judge* them:
it cannot tell, in untyped JavaScript, which store a `status` belongs to, and
in any language it cannot tell code that decides on a status from code that
only shows it. So the reader should list candidates beside the entity, and an
agent or a person should judge them. It should not be a check failure. In
every other language, it is an agent's job.

## How it was tried

A throwaway pass over each repo's own TypeScript and JavaScript (tests and
scripts left out), using the TypeScript parser the reader already uses. It
listed every comparison of a field named `status`, `state`, `stage` or `phase`
to a word: `x.status === 'staged'`, `!==`, `==`, a `switch` on it, and
`['a', 'b'].includes(x.status)`. The hits were then read by hand.

| Repo | Files read | Comparisons | With a word the lifecycle has |
| --- | --- | --- | --- |
| Wardrobe backend (TypeScript, set up) | 71 | 36 | 29 garment statuses: 13 in `garments-manager`, 16 outside it |
| Mosaic (JavaScript, not set up) | 484 | 137 | depends on the lifecycle; see below |

### Wardrobe

All 29 hits with a garment status really were about a garment: the words
alone were enough, because no other store there uses `cutting`, `tagging` or
`staged`. Of the 16 outside the keeping module:

- **5 decide something.** The `cutting` and `tagging` features check the
  garment's status before they act (`functions/src/cutting/index.ts:36, 43`,
  `functions/src/tagging/index.ts:35, 56, 97`). Two are a trigger's filter on
  what changed, and three repeat a guard the module's move already makes.
  These are what ADR 43 means by a status decided outside its module.
- **11 only show it.** The terminal client and its web page read the status
  the API hands back to choose what to show (`client/web/app.js:122, 137, 211,
  319, 352`, `client/src/test-wardrobe-handler.ts:36, 61`). Showing a status
  is a page's job; these are not faults.

No syntax tells the two apart: both are `if (garment.status === '…')`.

### Mosaic

Most of the 137 comparisons are not about stored records at all:
`status === 'fulfilled'` and `'rejected'` are promise results (17 + 3),
`state === 'unchanged'` and `'changed'` are a form's state (15), and
`phase === 'command'` is a parser's step (6). With a lifecycle named, the
words cut that down, but not cleanly:

- **A person's membership** (`visitor`, `regular_attender`, `member`,
  `inactive`) is found well: a `switch` in `shepherding-core.js:642` and its
  copy in `public/`, and two `inactive` checks in a migration.
- **A roster response** (`confirmed`, `declined`) is found in nine places
  across printables, auto-assign, cover and the recurring roster. These are
  real decisions made outside any one module, the kind the check is for.
- **`failed`** shows the limit: of 10 hits, 6 are a notification's delivery
  status (`notification-admin-core.js`, `admin-dashboard.js`) and 4 are a
  screen's save state (`live-fields-core.js`, `my-info-live.js`,
  `profile.js`). In untyped JavaScript nothing says which
  is which, so a lifecycle with a common word like `failed` or `done` gets
  false hits.

## What it would miss

- Comparisons through a name: `status === STATUS.STAGED`, or a lookup table
  `LABELS[status]`. The constant would have to be followed to its word.
- A query that decides: `where('status', '==', 'staged')` in Firestore, or
  `WHERE status = 'staged'` in SQL. The first is a call, easy to add; the
  second is a string.
- Every language but TypeScript and JavaScript, which the reader does not
  parse: the cutter's Python here, and any backend in Go, Python or Ruby.

## What to build, if anything

A small step, not a check rule:

1. For each entity, the reader lists comparisons of its field to one of its
   statuses outside the keeping module, in TypeScript and JavaScript, queries
   included. The words filter by the lifecycle, so `fulfilled` and `unchanged`
   never show.
2. The MCP's `map` shows them under the entity as *compared outside
   garments-manager*, and the entity view can show them on the small map. No
   check failure: showing a status is fine, and only a person or agent can
   say which ones decide.
3. Setup already tells the agent to list these for the person (setup 0.8.0,
   step 2c). With the reader's list in hand, the agent judges each instead of
   searching for them.

Using TypeScript's type checker would tell a garment's `status` from an
outfit's in typed code, but it needs the whole program loaded, far slower
than reading one file at a time, and helps nothing in JavaScript. Not worth it
until the list above proves too noisy on a real repo.
