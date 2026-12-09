# codegraph

The codegraph app lives in **`desktop/`**: a window that shows a person's
projects, the codebases in each one, and whether each codebase is set up and
up to date. Read `desktop/CLAUDE.md` before changing anything. The words
the project uses are in `codegraph/terms/`, one term to a file, its
decisions in `codegraph/adr/`, one to a file, and its look in `DESIGN.md`.

This repo is set up for codegraph like any other: `codegraph.config.json` at
the root names its containers, and every file in `desktop/` carries a tag
saying what it is. The check that holds the code to them runs in
`npm test` (from `desktop/`).

The first codegraph, a Python plugin in `legacy/`, was retired and deleted
(ADR 0040). Its history is in git; nothing here depends on it.

<!-- tracker-config -->
## Tracker

- **Short name:** CG (ticket keys look like CG-12; epics like CG-E-1)
- **Tickets:** notion
- **Docs:** codegraph. Not `repo`, and not Notion:
  - **The glossary** is `codegraph/terms/`, one term to a file. Write a term
    with codegraph's `terms` skill.
  - **ADRs** are `codegraph/adr/`, one decision to a file. Record one with
    codegraph's `decide` skill.
  - Never write `CONTEXT.md` or `docs/adr/`, and never put a term or ADR in
    Notion's Docs database or its Decisions folder. The check holds the code
    to the files in `codegraph/`, so a decision anywhere else is not read.
  - Research write-ups and other repo docs stay in `desktop/docs/`.
- **Notion home:** https://app.notion.com/p/42b7da5cfe5c81c59df7f20da160fc52
- **Tickets data source:** collection://42b7da5c-fe5c-8197-b8c8-000b7d45174a
- **Epics data source:** collection://42b7da5c-fe5c-810b-aa67-000b65a4ce05
- **Docs data source:** collection://42b7da5c-fe5c-8102-8c86-000bb627bfbc
  (only for ticket PRDs, meeting notes and the like, never terms or ADRs)
- **Columns:** To Plan → To Do → In Progress → In Review → Done

Keys with a dot, like CG-11.4, are the older checkpoint items in
`desktop/docs/plan.md`, kept as history. New work is a Notion ticket.

Plan a ticket with `/plan-ticket <KEY>`. Build one with `/implement <KEY>`.
<!-- /tracker-config -->

<!-- codegraph:start -->
## Codegraph

This repo is set up for codegraph: its architecture is read from its code.
`codegraph.config.json` names its containers and the projects it serves,
and every code file carries a `codegraph:` tag saying which component it
belongs to. There are no architecture docs to keep up; the tags are them.

How to work here:

1. **Look first.** Call the codegraph `map` tool to see the containers,
   components and wires before deciding where a change goes. Put each piece
   of work in the component it belongs to, not where it is quickest to write.
   The map may also carry notes and other annotations people drew over it:
   read them, but they are not the architecture, they never change the code,
   and nothing on them is yours to build.
2. **Keep the kinds apart.** Only a module touches stored data or anything
   outside its container. A feature is thin and names the modules it `uses`.
   A page hands what a person sets off to a feature. A trigger starts a
   feature from a schedule, an event or a command.
3. **Keep tags true as you go.** A new file gets its tag when it is written.
   A new import from another component gets words saying what it is for:
   `// codegraph: wire <what it is for>`, on the line the import starts on or
   on a line of its own just above it — never on a closing `} from '...'`
   line, where the reader will not find them. A name other components take
   goes on its module's front door, a default export as the word `default`.
   Call the `instructions` tool with topic `tags` for the full rules.
4. **Check before you finish.** Call the codegraph `check` tool. The work is
   done when it lists nothing you added. If the tool is missing, the
   codegraph MCP is not connected here: say so rather than skip it.
5. **Keep to the design system.** If the repo has a `DESIGN.md`, style
   with its tokens (`var(--colors-action)`), never a raw colour or size;
   build pages from its UI blocks; and lay a page out by the recipe in
   `recipes/` it follows. Before changing a UI block, call `working-on` with
   `ui block <folder>/<Name>` so the person can watch it change live. Call
   the `instructions` tool with topic `design-system` for the rest.
6. **A proposal is a failing test.** If `codegraph-proposal/` is on this
   branch, the person drew a change for you to build, and the check fails
   until it is built. Call the `instructions` tool with topic `proposals`
   for how to build one, and how to make one from a sketch.
7. **Draw what you mean.** To show the person a design before building it,
   draw it as a sketch: whole with `draw`, or step by step with `edit` while
   they watch your cursor. When they say "this" or "here", the `looking` tool
   says which sketch they have open and what they are pointing at. Call the
   `instructions` tool with topic `sketches` for how.
8. **Words and decisions live in `codegraph/`.** The project's terms are in
   `codegraph/terms/` and its decisions in `codegraph/adr/`, read together as
   its ontology map, and the check holds the code to them. Name things with
   their terms, never their avoid words. Use codegraph's skills to write a
   term or record a decision, or call the `instructions` tool with topic
   `terms` or `decisions`. Any other skill that writes a glossary or ADRs,
   such as to `CONTEXT.md` or `docs/adr/`, does not do so in this repo.
<!-- codegraph:end -->
