---
term: Move
avoid: [transition, reducer]
---
One named way a record goes from one status to another, such as saveTags,
which takes a garment from tagging to staged. A move is a function in the
module that keeps the entity, marked with a move tag; the features that call
it are what set it off.
