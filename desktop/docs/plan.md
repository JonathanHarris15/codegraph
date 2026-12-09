# The build plan

How the new codegraph gets built, in checkpoints. Each checkpoint ends in
something a person can open and try. The words are in `../../codegraph/terms/`; the
decisions in `adr/`.

Tickets are numbered `CG-<checkpoint>.<n>`. Each one is built test-first at
its seam and ends with the tests and the check clean. A ticket marked
**(ask)** needs a call from Jonathan before it starts; the rest can be built
and shown.

**Tickets now live in Notion** (the `CG - Codegraph` teamspace; the root
`CLAUDE.md` links it). This plan stays as the history of how each checkpoint
was built. The items still open here moved over on 2026-12-02:

| Here | In Notion |
| --- | --- |
| CG-2.9 | CG-1 |
| CG-6.1, CG-6.2 | CG-2, CG-3, under epic CG-E-1 |
| CG-7.10 | CG-4 |
| CG-8.6 | CG-5 |
| CG-9.10 | CG-6 |
| CG-11.10 | CG-7 |
| CG-9.4 (type styles) | CG-8 |
| CG-9.5 (cards on the canvas) | CG-9 |

The "Still rough" and "Later" notes under each checkpoint did not move.

## Checkpoint 0: Ground

The app speaks the new words and the rules every repo will carry are written.

- **CG-0.1** Commit the glossary and ADRs 0002–0007. (done)
- **CG-0.2** (done) Rename codebase to software system through the app: the store,
  the features, the page. The projects file on disk is read in both shapes
  so nothing is lost.
- **CG-0.3** Write the tag rules and the codegraph config as ADR 0008 (done): what a
  tag says at each level, how a wire's kind and phrase are written beside the
  call, how a repo names its projects (ADR 0006). Every repo will carry
  these, so they are fixed before anything reads them.

## Checkpoint 1: The map, read-only

Open a project, see its map, zoom from project down to code, switch branch or
commit.

The map is first proven on a small repo the tests build by hand. Indie-stack
shows as "not set up" until checkpoint 2 sets it up; tagging it by hand now
would only be setup done badly.

- **CG-1.1** (done) The reader, in TypeScript (ADR 0005): reads the tags and config
  of a repo at a point (the live folder, a branch or a commit, ADR 0003) and
  returns its containers, components, code and wires. Uses the legacy Python
  as a guide, not a source.
- **CG-1.2** (done) Reading a project: its software systems, their wires to each
  other and to shallow software systems.
- **CG-1.3** (done) The canvas: cards and wires at each level, tunnelling by zoom,
  passing through levels with one card (ADR 0002).
- **CG-1.4** (done) The page map: pages as cards with leads-to wires, and an empty
  frame where the screenshot will go.
- **CG-1.5** (done) Branch and commit switcher on the canvas.
- **CG-1.6** (done) Open a project from the grid onto its own canvas.

**Try it:** open the test project, zoom to a component, switch to an older
commit and watch the map change. The click-through test does exactly this;
set `CODEGRAPH_PICTURES` to a folder to keep a picture of each step.

Still rough: wires can pass behind cards, and only TypeScript and
JavaScript are read for names and imports.

## Checkpoint 2: Setup through the MCP

Point your own agent at indie-stack and have it set up in one sweep.

- **CG-2.1** (done) The MCP server: a container of its own that serves the map, the
  check, and every instruction the agent needs (ADR 0004).
- **CG-2.2** (done, but for CI) The check, in TypeScript: every file tagged,
  every wire has its words, tags match the code. Runs from the MCP and from a
  terminal (`node out/main/mcp.js check`). CI before merge waits on CG-2.9.
- **CG-2.3** (done) The setup instructions: many sub-agents, one sweep; reshape the
  code to fit the conventions; tag every file and write every wire's words;
  write the config naming its projects; tell the agent to change its own
  context file; carry over legacy tags whose meaning holds and delete the
  rest of the legacy residue (`CLAUDE.md` block, `.claude` plugin line,
  `plans/`, `.codegraph/`).
- **CG-2.4** (done) Screenshots: the UI tests take a picture of each page they walk
  and the page map shows it.
- **CG-2.5** (done) Shallow software systems suggested from calls out of the code,
  shown only once a person agrees.
- **CG-2.6** (done) GitHub discovery reads the config, not the old plugin file
  (ADR 0006).
- **CG-2.7** (done) Set up indie-stack for real, on a branch, and merge it.
- **CG-2.8** (done) Give each project in the app its short name, the one repos name
  in their config (ADR 0008), and match repos to projects by it. Today the
  app's project names happen to match.
- **CG-2.9** Publish the MCP as a package, so another repo's CI can run the
  check without this folder on the machine.

**Try it:** indie-stack's whole map on the canvas, screenshots on its pages.
The projects page shows the one command that connects Claude Code to the
MCP; after that, "set this repo up for codegraph" is enough.

On a busy level, a card with many wires into it shows each wire's verb alone
and lists the full sentences beside the card when it is pointed at.

## Checkpoint 3: Sketches

Draw on a project and keep what you drew.

- **CG-3.1** (done) Drawing tools on the canvas: cards, wires, text, at any level.
- **CG-3.2** (done) The sketch library, kept with the project in the app.
- **CG-3.3** (done) Start a sketch from a snapshot of the map.
- **CG-3.4** (done) Mockups on a sketch's pages, picked from a file. Dragging a
  picture straight onto a card is still to come.
- **CG-3.5** (done) The MCP serves a sketch to the agent.

**Try it:** snapshot indie-stack, sketch a new page, hand it to your agent
and have it describe what it sees.

The MCP's `sketches` and `sketch` tools hand a sketch over in words, with
the file of each mockup for the agent to open. A sketch drawn as a sketch
can stop at any level; opening an empty card is how you draw inside it
(ADR 0011).

After the canvas design pass, drawing was rebuilt around how Lucidchart
works: a card library beside the tools, dots on a card's sides to draw
wires (a click on one adds a wired card beside it), typing straight onto
cards and wires, box and Shift picking, dragging groups with alignment
guides and grid snapping, a bar over what is picked, a right-click menu,
undo and redo, copy, paste, duplicate and Alt-drag, the arrow keys, and a
panel that always says what is picked or how to draw. Every wire reads as a
sentence, everywhere: "write-note uses notes to save the note".

Still to come: dragging a picture straight onto a card for its mockup;
cards that can be resized.

## Checkpoint 4: Proposals

Draw a change; the agent builds it while you watch.

- **CG-4.1** (done) A proposal file on its branch, one per branch (ADR 0007), drawn
  over the map: unbuilt parts look unbuilt.
- **CG-4.2** (done) Draw a proposal directly on the canvas.
- **CG-4.3** (done) The agent makes proposals from a sketch through the MCP, one per
  software system it changes.
- **CG-4.4** (done) The agent reports which card it is on, and the canvas follows.
- **CG-4.5** (done) The built rule: the check says when a proposal is built, and the
  change that builds it deletes it.
- **CG-4.6** (done) Mockups on a proposal shown beside the page's screenshot.

**Try it:** "take this sketch, make it the proposal on this branch, then
build it," and watch indie-stack change on the canvas.

The file and what the check holds it to are in ADR 0008. Over the map, a card
still to build is dashed with a "To build" mark, one built says so, and one
crossed out is struck through. The bar shows how many parts are built; the
list behind it names each, and anything that changed without being drawn.
The canvas redraws itself whenever a repo's files change, a branch is checked
out, or the agent says where it is, and follows the agent unless told not
to. "Propose a change" draws over the map: what is added is to build, and
Delete crosses out what is in the code. On the main line it first makes a
branch. A proposal stops at components; what goes inside them is the agent's.

The agent's tools are `propose` (from a sketch) and `working-on`; the
`proposals` topic of `instructions` tells it how to build one.

Still rough: a proposal is drawn per software system, so a wire between two
systems is not proposed yet; that comes with checkpoint 6.

## Between checkpoints: annotations

Done after checkpoint 4, at Jonathan's ask. Maps and sketches carry
annotations (ADR 0009): text, sticky notes, callouts, lines and arrows,
frames, lists, code blocks, flowchart shapes, containers and shapes, from a
library beside the tools (Shift+A) that is searched by name. Each sits on a
layer (Shift+L), shown or hidden, and each layer says whether it lines up with the
diagram's cards. An annotation dropped by a card keeps beside it as the card
moves; a line's end holds the card or annotation it lands on. Cards never
line up with annotations. Frames and boxes sit behind the cards and are
picked by their edge or title, so the board inside them still pans. A
picked annotation gets a bar to colour, duplicate or delete it, and Ctrl+Z
undoes on the map as in a sketch. The MCP's `map` and `sketch` tools say
what is drawn and where, and that it is not the architecture.

A sketch's old notes became sticky notes on a Notes layer, and every way to
add a note now adds one.

## Between checkpoints: moving the map about

Done after annotations, at Jonathan's ask. A card and a wire's sentence can
be dragged anywhere on a map as well as on a sketch, so a crowded level can
be untangled (ADR 0010). Where things were put is an arrangement, kept
beside the map; a right-click puts one card or the whole level back. Going
into a card is now a double-click, since the single click picks it up, and
pointing at a card and pressing F fills the screen with it. Hovering a card
lights the wires into and out of it, with a dash running the way each
arrow points.

## Between checkpoints: keys like an art program

One letter for each thing you reach for, and it works whatever is picked:
V pick, H pan, Z zoom box, W wire, N sticky note, T text, A arrow, L line,
R rectangle, O circle, D decision. 1 to 9 pick the cards of the level being
drawn, in the card library's order, so the same key means the first kind at
every level. [ and ] step through the annotation layers. ? lists them all.
So letters can always pick tools, no key writes on anything: a double-click
on a card's name or what it is for changes that field, and on a wire or a note
writes on it. A new card still opens ready for its name.

A sticky note has a dot on each edge. Drag one out and it points an arrow
anywhere, or click it for a short one: a pointer, part of the note, holding
nothing at its tip. Delete takes a picked pointer, not its note, and dragging
its tip back on the note takes it too.

## Between checkpoints: the drawing look

Done at Jonathan's ask, after he picked from ten card designs tried side by
side. The app now looks like a drawing (ADR 0033): drafting-paper grid,
square corners, corner marks in each card's kind colour, labels in the code
face, what is inside a card as tiles, a store's fields as a striped table,
and square ports where wires meet. Wires into one card join and go in as
one line to one arrow, with a dot where each joins (ADR 0034).

## Checkpoint 5: Codegraph sets itself up

Run setup on this repo. The desktop app is reshaped and tagged. Legacy shows
as a container that gets tags only, no reshaping, until it is retired.

- **CG-5.1** (done) Set up Codegraph on a branch and merge it.
- **CG-5.2** (done) Point the desktop `CLAUDE.md` at the new check and drop the
  Python one. Legacy is deleted (ADR 0040), not kept as a container.

## Checkpoint 6: A new project from a drawing

Draw a project that does not exist yet and have the agent make it.

- **CG-6.1** The agent makes a repo for a software system that has none, sets
  it up, and adds the proposal to it.
- **CG-6.2** Link the new repos to the project in the app as they appear.

**Try it:** sketch a two-system project from nothing and hand it over.

## Checkpoint 7: Working together

Projects and sketches online; members see each other at work. Decided in ADRs
0016 to 0021. Everything that talks to Firebase sits behind one front door, the
`cloud` module, with a folder on disk standing in for it until the Firebase
project exists. `docs/firebase.md` lists what is left to connect.

- **CG-7.1** (done) The cloud front door, and the stand-in.
- **CG-7.2** (done, but for the real sign-in) Sign-in with GitHub; members and roles;
  invites; handing over.
- **CG-7.3** (done) Each map keeps its own arrangement and notes; merges.
- **CG-7.4** (done) GitHub maps and local maps, with no working copy needed, and
  software systems out of reach.
- **CG-7.5** (done) Proposals only from sketches, never on the main line.
- **CG-7.6** (done) A computer's copy and the online copy keep in step, offline too.
- **CG-7.7** (done) Cursors, badges and held things.
- **CG-7.8** (done) Revisions and restoring them.
- **CG-7.9** (done) Loose sketches: their library, sharing, moving, copying.
- **CG-7.10** Connect Firebase, and test sign-in on the real project. *Connected: sign-in proven,
  rules deployed (`npx firebase deploy --only firestore:rules,database,storage`), one
  person's project goes up and comes back. Left: two computers, and testing the rules.*

**Try it:** `npm run together` opens two windows as two members, with a folder
standing in for Firebase. Link a repo in one, and move about in both.

Still rough:

- Signing in as someone else on the same computer keeps the first person's loose
  sketches there, and drops their projects. Each computer is taken to be one person's.
- A squash merge cannot be told from git's history, so the main line keeps its
  layout and picks up no notes (ADR 0019).
- A member's own layout on a local map is not kept apart per computer's repo: two
  working copies of one repo on one computer share it.
- Dragging a sticky note holds it for others, but its ring is only drawn on cards.
- The stock card library is per computer, as before; it does not go online.
- The drawing options a directly drawn proposal used (`floor`, `locked`) are left in
  the canvas, unused.

## Checkpoint 8: Stores and their shapes

See what a database holds, design the one it should become, and have setup
hold the code to it. Decided in ADR 0023. Proven on Mosaic, which keeps about
60 Firestore stores with nothing holding their shape.

- **CG-8.1** (done) The reader reads stores: `store X in Y inside Z from
  P.schema.json`, and the shape from that JSON Schema — each field, fixed or
  open, what an open part holds, and `pointsAt` as `points at` wires between
  stores. A store with no schema to read has its shape unknown. Nothing draws
  them yet: the canvas skips wires between stores until CG-8.2.
- **CG-8.2** (done) Stores on the map: a database opens to its store cards,
  fields on their faces, inner stores inside their stores, `points at` wires
  between them, and `keeps` wires reaching the store. The MCP's `map` says the
  same, a field to a line. A store card lists eight fields and says how many
  more; a field every record has is in bold, and one that points at a store
  shows that store instead of what it holds.
- **CG-8.3** (done) Stores on a sketch: inside a database the card library
  offers only a store, and inside a store only an inner store. A picked store's
  fields are written in the panel beside the board, not on the card: a row
  each, with what it holds, what it points at, and whether every record has it.
  A new store is fixed with no fields; switching it to open asks what any other
  field holds. Pointing a field at a store drawn beside it wires the two. A
  snapshot carries stores as they stand; the MCP's `sketch` says them.
  After trying it, the same design opens beside the card on the board, from
  "Fields" on the bar over a picked store: fields with their type (text,
  numbers, yes or no, a date, choices, a list of any of these, a record), and
  the store's inner stores, with a box to add one. On a picked database the
  bar's "Stores" lists its stores and adds one. A record's own fields are not
  drawn yet; it is "a record", for the agent to settle.
- **CG-8.4** (done) Stores in a proposal: the file lists each store it adds,
  changes or crosses out with its whole shape, and the built rule holds the
  schema to it, saying what each store still lacks. A change that touches the
  records already kept names its migration, and is not built until the script
  is there; crossing a store out needs none, since its records are left alone.
  A new module that keeps only stores the proposal draws counts as part of
  them. Over the map, a new store is drawn faint with its fields, and a
  changed one is marked to build until its schema matches.
- **CG-8.5** (done) Setup and the check: the setup instructions find every
  store, give each one module, write its schema from the writes the code really
  makes, fixed only where the code proves it, and check every write against it;
  they leave the data alone and list changes to it as sketches to draw. The
  check reports a store whose tag names no schema, at that tag, with the fix.
  Every repo already set up fails the check until its stores have schemas.
- **CG-8.6** (ask) Set Mosaic's stores up for real, on a branch, and try it
  before merging.

**Try it:** open Mosaic's database, open `people`, see its inner stores and
everything that points at it. Snapshot it, close an open store on the sketch,
and hand it to the agent as a proposal with its migration.

Later: the shape writes the field checks in Firestore's own rules, so a write
that skips the code is caught too.

Still rough: a `points at` line drawn by hand on a sketch, or one left behind
when a field stops pointing, is not tidied up; only the field counts.

## Checkpoint 9: The design system

See how a software system looks, try its UI blocks, and hold its pages to their
recipes. Decided in ADR 0024.

- **CG-9.1** (done) The reader reads DESIGN.md at a repo's root, in Google's format:
  each token, its tier (raw, purpose, block), what it names, and the words under
  it. The MCP's `map` says them.
- **CG-9.2** (done) The token view: each colour a swatch, each space a box that size,
  each radius a corner, each type style a line set in it. Picking a token shows
  what it names and everything that names it, down to the UI blocks. Text and
  background pairs show their contrast.
- **CG-9.3** (done) Changing a token in the view writes DESIGN.md in the working
  copy, making a branch first on the main line.
- **CG-9.4** (done, for colours, spacing and corners) The check: the theme matches DESIGN.md; no raw value where a token
  belongs; nothing skips a purpose token for a raw one; an exception says why
  and is listed apart.
- **CG-9.5** (done, in the design view; not yet as cards on the canvas) UI blocks: the reader reads `ui block` tags, their folders, their
  options and what each means, and their states files. The design system
  module opens to its UI blocks by folder, each with its screenshot.
- **CG-9.6** (done) Recipes: the reader reads `recipes/`, and pages that say
  `follows`. The page map marks each page with its recipe; a recipe opens to its
  words beside its reference page. The check holds a page to its recipe's
  UI blocks, and the reference page to its recipe.
- **CG-9.7** (done; the dev server's page for it comes with setup, CG-9.9) The live view: a pane running a UI block's states, or a
  recipe's reference page, from the repo's own dev server, with a control for
  each option. Web apps only to start, React on Vite first; native apps get
  screenshots of their states.
- **CG-9.8** (done) The live view follows the agent: `working-on` can name a UI block,
  and the pane moves to it and changes as its files do.
- **CG-9.9** (done) Setup: a `design-system` topic in the instructions. Setup writes
  DESIGN.md from the values the code really uses, makes the theme from it,
  swaps raw values for tokens, tags UI blocks, writes their states, gives them
  live addresses, and writes a recipe for each kind of page three or more pages
  share.
- **CG-9.10** (ask) Set a real repo's design system up, on a branch, and try it
  before merging. Ask: which repo.

**Try it:** open a set-up web app's design system, drag a space wider and watch
the UI blocks that use it move. Ask the agent to give `SettingsRow` a hint under
its label, and watch the live view change as it works.

Later: one design system shared by several software systems; tokens from Figma;
suggesting a new UI block or recipe when several pages build the same thing by
hand; contrast measured on the running page.

## Checkpoint 10: The ontology map

A project's terms and decisions are files in each repo, the check holds the
code to them, and the app shows them as a graph and a dictionary (ADRs 0035,
0036, 0038). Released as 0.6.0; CG-10.6 and CG-10.7 in 0.6.1.

- **CG-10.1** (done) Terms and ADRs live in `codegraph/terms/` and
  `codegraph/adr/`, Markdown with a YAML head; ADRs on the team's template, six
  sections. The reader reads them into each map.
- **CG-10.2** (done) The check holds the code to them: accepted ADRs' rules
  (never reaches, only through, only writer), a term's store and links against
  the store's shape, avoid words in code names, missing references, and an
  accepted ADR with a section left empty.
- **CG-10.3** (done) Shared terms: one repo defines a term and the others borrow
  it, a copy pinned to a commit. The MCP's `borrow` writes the copy; `check`
  says when a copy is edited by hand, stale, or gone, and when two repos that
  reach each other both define a word.
- **CG-10.4** (done) The ontology map in the app: the ontology graph to look at,
  each software system in a bubble, and the dictionary to write in. Edits are
  written as files on a branch off the main line, shown as a diff, and
  committed a repo at a time.
- **CG-10.5** (done) Codegraph's skills, in the `codegraph-app` plugin (ADR
  0037): setup, terms, decide, grill, check, design and propose. The plugin
  starts the installed app's MCP; the MCP says when the skills are older than
  the app, and a repo's row says when they are missing or old. Setup moves a
  repo's `CONTEXT.md` and `docs/adr/` into `codegraph/` and turns the plugin on.
- **CG-10.6** (done) Say on a repo's row when its setup has fallen behind what
  setup asks now, and hand over a prompt to bring it up to date (ADR 0039).
  Setup writes `"setup"` into the config; the app compares it with its own.
- **CG-10.7** (done) Clean up an older codegraph in Claude Code (ADR 0039): the
  app finds a hand-added MCP, the legacy plugin, and missing or old skills, and
  one click fixes them with Claude Code's own `claude` command.

**Try it:** open a project's ontology map, write a term in the dictionary, wire
it to another in the graph, and commit both from the changes drawer.

Later: borrowing a term from the dictionary; a term's card on the code map
beside the store it names; rules about what is inside a file.

## Checkpoint 11: Entities

See the things an app keeps that change over time, such as a garment that is
cut, tagged and staged, as one idea: what it means, its lifecycle, and the
cards that move it. Design one before its code exists, and have the check hold
the code to it. Decided in ADR 0043. Proven on Wardrobe's garment. Released as 0.7.0.

Each move is set off by a named feature, so the edges are made thin first
(11.1 to 11.3). The reader (11.4) comes before everything that shows or checks
an entity. 11.5, 11.6 and 11.9 can then run side by side; 11.7 and 11.8 need
11.6.

- **CG-11.1** (done) A trigger only hands an ask to a feature; the check says
  when one reaches a module. Setup 0.7.0. Wardrobe's API is one trigger handing
  each call to its own feature (wardrobe-backend PR 34).
- **CG-11.2** (done) A page is thin too: the check says when a page reaches a
  module that keeps a store or reaches outside its container. It reads the
  file the page takes from, and the files that one uses inside its module,
  so types and plain helpers stay allowed.
- **CG-11.3** (done) Every feature is started by something: the check says when no
  page or trigger reaches a feature.
- **CG-11.4** (done) The reader reads entities: a term's `lifecycle` (the field, each
  status with its sentence, which are ends, and each move's from and to) and
  `move` tags in code, `// codegraph: move saveTags tagging -> staged`. The map
  knows each entity's store, its keeping module, where each move is written and
  what sets it off: the features that call it and the triggers and pages that
  start them. The MCP's `map` says them.
- **CG-11.5** (done) The check holds code to lifecycles: a move tag outside
  the keeping module, a move or status the lifecycle does not have, a status
  nothing moves into, and one nothing moves out of that is not an end. It also
  says when an end is left, a move is tagged twice or with other statuses than
  the lifecycle, and when the field is not the store's or allows other
  statuses. A move not yet tagged is shown as not built, not reported.
- **CG-11.6** (done) Entities on the ontology map: a third kind of node on the
  graph, a ring with a notch for each status, and a dictionary entry with the
  term's parts plus its lifecycle, statuses as a row to pick from and moves as
  a list, each with where it starts and lands. The lifecycle is written in the
  dictionary like any other field.
- **CG-11.7** (done) The entity view: clicking an entity takes the rest of the
  graph away entirely and blooms the entity out where it sits, into its
  statuses and moves, each move labelled with what sets it off. Its entry opens
  on the right; on the left, a small map of the whole architecture with the
  entity's cards in colour and the rest in grey. Picking a status, a move or a
  card lights what it runs through, in all three. Escape goes back.
- **CG-11.8** (done) Change the store from an entity: opens a sketch with the
  store on it, in the database that keeps it, to hand to the agent as a
  proposal (ADR 0020).
- **CG-11.9** (done) Setup finds lifecycles: the instructions find a store's
  status field, write the entity's lifecycle and tag its moves in the keeping
  module. An entity written before its code is built by the agent from its
  lifecycle. Bumps the setup to 0.8.0 (named 0.7.0 since ADR 0044), which also asks for thin pages (11.2)
  and a start for every feature (11.3).
- **CG-11.10** (ask) Set Wardrobe's garment up as the first entity, on a branch,
  and try it before merging. Built on wardrobe-backend's local branch
  `claude/garment-entity` (setup 0.8.0, now 0.7.0, Wardrobe's tests pass); waiting on a
  person to try it and say whether to merge.
- **CG-11.11** (done) [research] A status decided outside its module: can the
  reader find a status compared by a feature or page, such as `status ===
  'staged'`, reliably across the languages it reads, or is that an agent's
  job? Both: the reader finds candidates in TypeScript and JavaScript well
  once a lifecycle names the field and statuses, but cannot tell a store's
  `status` from another's in untyped code, or a page showing a status from a
  feature deciding on it. List them beside the entity for an agent to judge;
  not a check rule. `docs/research/status-decided-outside-its-module.md`.
- **CG-11.12** (done) [prototype] Hidden lifecycles: two or more flags on a
  record that together act as one status. Tried on Wardrobe and Mosaic by the
  reader and by an agent; the agent found nine real ones, the reader two of
  eighteen. Kept the agent: setup asks it to list them for the person.
  `docs/research/hidden-lifecycles.md`.
- **CG-11.13** (done) The map lists each entity's status compared outside
  its keeping module, Firestore queries included, for the agent to judge in
  setup and the person to see on the small map (marked ≠). From 11.11.

**Try it:** open Wardrobe's ontology map, click Garment, pick `tagging`, and
see `saveTags` light up on the small map from the `tag-garment` trigger
through the `tagging` feature to `garments-manager`. The check says nothing
moves a garment to `merged`.

Later: a move that changes two entities at once; a record with two statuses;
a lifecycle drawn on a sketch as well as written in the dictionary.
