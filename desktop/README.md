# codegraph desktop

The app you open. One screen: your projects as a grid of cards.

A **project** is a piece of work — "Mosaic Manager", not "the api repo" — and
it holds one or more **systems**. A software system is a repo on this computer that
git tracks and that codegraph is turned on inside. Each card says, for each
system:

- **codegraph on**, with how many of its files carry tags — or **needs setup**,
  and hovering says what is missing.
- **level with GitHub**, **3 behind GitHub**, **2 to push**, or **diverged** —
  so you can see at a glance where a copy has fallen behind the cloud.
- **uncommitted changes**, where there are any.

**New project** makes an empty one. **Link a repo** points it at a folder
already on this computer: the app reads it and remembers where it is. It never
moves code. Turning codegraph on inside a repo is your agent's job: see **Your
agent** below.

## Your agent

Codegraph's skills reach Claude Code as a plugin, `codegraph-app`, which also
connects it to this app. **Your agent** on the projects page gives the command;
run it once in a terminal:

```
claude plugin marketplace add JonathanHarris15/codegraph && claude plugin install codegraph-app@codegraph
```

Open the app once afterwards, so it can tell the plugin where it is, then start
a new session and ask your agent to set a repo up (`/codegraph-app:setup`).

When Claude Code still has an older codegraph (an MCP added by hand with
`claude mcp add`, the legacy plugin, or skills older than the app), a note in
the corner of the projects page says so, and **Clean up** fixes it with
Claude Code's own command. A repo set up by an older codegraph says so on its
row, with a prompt for your agent to set it up again.

## The ontology map

A project's terms and decisions live in each repo's `codegraph/` folder. The
**Ontology map** button on a project's map opens them as a graph to look at and
a dictionary to write in. What you write there is saved as files on a branch
off the main line, `ontology`, and committed from the view when you say so;
nothing reaches GitHub until you push.

**Refresh** fetches from GitHub first, then recounts. Without it the app says
what git last knew.

Sign in with a GitHub token and the app also shows the repos you are part of
that are set up for codegraph but are **not on this computer**. Cloning one
from here is not built yet: clone it yourself, then link it.

## Running it

```
npm install
npm run dev
```

`npm run build` bundles it into `out/`; `npm start` runs what was built.

## Making the installers

`npm run package` builds the app and writes installers into `release/` for
the computer it runs on: on a Mac, a `.dmg` for each kind of Mac. Then
`npx electron-builder --win --linux --publish never` makes the setup `.exe` for
Windows and the `.AppImage` for Linux from the same build. The icon is drawn in `build/icon.svg`; `build/icon.png` is that drawing
at 1024 pixels, which the builder turns into each system's icon.

The app is kept as plain files inside the install, not packed into one
archive, because the codegraph MCP runs under `node` from the installed
`out/main/mcp.js`, and `node` cannot read inside the archive. The installers
are not signed, so Mac and Windows each warn the first time; the release
notes say how to get past it.

## How it is put together

Modules, features, pages and triggers, with a `codegraph:` tag on every file
saying which one it belongs to. `CLAUDE.md` has the rules; `../codegraph/terms/`
has the words.
