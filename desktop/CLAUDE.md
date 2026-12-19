# codegraph desktop

The codegraph app. The words are in `../codegraph/terms/`, one term to a
file; its decisions are in `../codegraph/adr/`, one to a file; its tickets
are in Notion (the root `CLAUDE.md` links the board); and how it was built,
checkpoint by checkpoint, is in `docs/plan.md`.

This repo is set up for codegraph like the repos the app reads: a
`codegraph.config.json` at the repo root, and the tags of ADR 0008 in every
file (`src/modules/instructions/tags.md` has them in full).

## Architecture

Four kinds of component, and every source file says in a `codegraph:` tag
near its top which one it belongs to. The code is the architecture.

- **Modules** (`src/modules/`) do the real work behind a small front door.
  Only a module touches a store or an outside connection — the projects file
  on disk, git, the GitHub API, the keystore, the folder picker. The
  `reader` module reads another repo's code and tags into its map, at any
  point in its history (ADRs 0003, 0008). A module
  never calls a feature or the UI. Outside things are handed in by what starts
  the program (`useFolder`, `useVault`, `useChooser`) so a test can run the module for
  real without Electron.
- **Features** (`src/features/`) are the things a person asks the app to do.
  Each is thin, names the modules it `uses`, and returns what the page shows.
- **Pages** (`src/ui/pages/`, and the files in `src/ui/components/` only
  one page shows) are how a person reaches features. A page acts on
  features through `window.codegraph` and never does the job itself; it
  never takes from a module that keeps a store or reaches outside.
- **Shared parts of pages** (`src/ui/components/`, tagged `module`) and the
  design system are modules too. They act on no feature: a page hands one
  the features it may call, as an `act` typed off `Window['codegraph']`.
- **Triggers** start features without a page: `src/main/bridge.ts` when the
  window asks, `src/mcp/tools.ts` when an agent does. A trigger only hands
  an ask to a feature; it never reaches a module itself.
- Starting the window (`src/main/index.ts`), the preload and the root render
  (`src/ui/main.tsx`) only start the program, so they are `tooling`. They hold
  no decisions.

The codegraph MCP (`src/mcp/`) is a second way in: a program of its own,
run under node, that an agent talks to. Each of its tools hands to one
feature, like the bridge does for the window. Everything it tells an agent
lives in the `instructions` module, as Markdown.

The online side sits behind one module, `cloud`, whose `Cloud` type is everything
the app asks of it. `sync` keeps this computer's copy and the online copy in step
(ADR 0021), and every other module still just reads and writes its files, so the
MCP and offline work need nothing new. In tests, and with `CODEGRAPH_CLOUD_FOLDER`,
a folder stands in for Firebase; `docs/firebase.md` says what is left to connect.
With neither, the app runs on one computer as it always did.

Electron runs features in the main process, so every call from the page goes
through `src/main/bridge.ts` — one channel per feature, nothing else in it.
A feature the window needs goes in the bridge's `FEATURES` and the preload's
`NAMES`; the window's types come from the feature itself, and fail to compile
until both lists have it.

## How to work here

1. **Sort the request.** Decide what it is — a feature, a module, a page, a
   component — and put it in the layer it belongs to, not where it is
   quickest to write.
2. **Test first, at that layer's seam.** A module test uses real stores and
   real git in a temp folder, and fakes only what is outside the program
   (GitHub). A feature test calls the feature the way the page would and runs
   the real modules. Fake nothing this repo owns; where the runtime lacks
   something, say so in a `codegraph: fakes <what> because <why>` tag. A page
   test opens the app with `openTheApp` from `tests/yard.ts`, which keeps the
   window out of reach of whoever is using the computer: a stray double-click
   in it strands every test left in that file.
3. **Keep tags true.** A new file gets its tag when it is written. A new name
   other code may use goes on its module's front door; a feature that starts
   using a module adds it to `uses`. A new import from another component gets
   words saying what it is for, `// codegraph: wire <what it is for>`, on the
   line the import starts on.
4. **Film what a person can see.** Work a person can see or use is proved by
   its user stories, filmed in the real app: `npm run stories` runs every
   `tests/stories/*.story.ts` and leaves the films in `proof/<ticket>/`, with
   a page to watch them on. A story drives the page as a person would (`say`,
   `click`, `type`, `see` from `tests/stories/film.ts`) and `check`s what the
   film cannot show. It needs `ffmpeg`. The app's own Node is not the tests':
   a story, or a page test, is the only place a difference between them shows.
5. **Check before you finish.** `npm run typecheck`, then `npm test`. The
   check runs inside it (`tests/self-check.test.ts`), so `npm run check` alone
   is enough while you fix tags. The work is done when both pass.

## Running it

```
npm install
npm run dev     # the app, with the page reloading as you edit
npm run build   # bundles into out/
npm start       # runs what was built
npm run together  # builds, then opens two windows, as two members, with no Firebase
npm run stories   # builds, then films the user stories in tests/stories/ into proof/
```
