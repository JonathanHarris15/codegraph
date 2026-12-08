---
term: Rules commit
avoid: [ontology version, rules version]
settled by: [48]
---
The commit of the project repo that one code repo is checked against, named
in that repo's config. A new rule reaches the code repo when its rules commit
moves past it, in the same pull request as the code that keeps it.
