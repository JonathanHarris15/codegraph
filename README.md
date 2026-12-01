# codegraph

A map of a codebase drawn at the level people think in — systems, features,
modules, stores, pages — instead of files.

## Install

Download the installer for your computer from the
[latest release](https://github.com/JonathanHarris15/codegraph/releases/latest)
and open it. The release notes say what to do the first time it opens.

Then give Claude Code codegraph's skills, which also connect it to the app:

```
claude plugin marketplace add JonathanHarris15/codegraph && claude plugin install codegraph-app@codegraph
```

## What is in here

**`desktop/`** is the codegraph app. Open it and you see your projects as a
grid of cards. A project holds one or more codebases; each card says whether
each codebase is set up for codegraph, tracked by git, and level with the
copy on GitHub. Start here: [`desktop/README.md`](desktop/README.md).

The first codegraph, a Python plugin that drew the map beside the chat, has
been retired. The app turns it off for anyone who still has it.
