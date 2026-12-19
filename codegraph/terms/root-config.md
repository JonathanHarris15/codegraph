---
term: Root config
avoid: [settings file, project file, manifest]
settled by: [6, 49]
---
The `codegraph.config.json` at the top of a repo. A code repo's names the
projects it serves and its containers. A project repo's names its project
instead, under a `project` key: the project's id, name and short name, and
each software system on it, by an id and its GitHub copy. The id is what
keeps a project the same project when its repo is renamed or moved.
