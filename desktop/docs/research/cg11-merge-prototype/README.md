# CG-11 prototype: merging codegraph's files item by item

Throwaway code that answered CG-11. It is kept for reference, not built on.
The decision it led to is ADR 0053.

The fixtures it ran on are left out: they were real sketches and layouts from
one member's `~/.codegraph` folder, plus copies of `codegraph/terms` and
`codegraph/adr`. To run it again, put a sketch at `fixtures/sketch-big.json`
and `fixtures/sketch-small.json`, an arrangement at `fixtures/arrangement.json`,
an annotations file at `fixtures/annotations-top.json`, and copy
`codegraph/terms` and `codegraph/adr` into `fixtures/`. Then, from this folder:

```
node run.ts
node roundtrip.ts
```

## What an item is

| File | Item and id | Weak spots |
|---|---|---|
| Sketch | `card:<uuid>` (its parent is a field), `wire:<uuid>`, `layer:<id>`, `ann:<id>`. Cards and wires merge field by field. | Fixed layer ids (`agent`, `notes-<sketch>`) can be made on both sides; that merges fine. Card order is not an item. |
| Map arrangement | `spot:<card id>`, `spot:room:<card id>`, `spot:<wire key>` | Map wires have no id (`from>to>kind`), and a map card's id comes from its name, so a rename in code leaves its spot behind. |
| Map notes | `layer:<id>`, `ann:<id>` | — |
| Term | name, `store`, `points at:<term>`, lifecycle statuses and moves, `avoid` / `settled by` / lifecycle ends as sets, the definition as prose | No id but its file name: a rename on one side and an edit on the other clash. |
| ADR | each head field (lists as sets), the title, each `## ` section as paragraphs | Its id is its number: two branches can each add the same number. |

`updatedAt`, `from`, `head` and `merged` are bookkeeping, not items: both sides
change them on every edit, so they stay out of the merge.

## What it showed

- All 106 terms round-trip byte for byte; 46 of 48 ADRs do (the other two only
  change YAML quoting); sketches and arrangements round-trip equal.
- Different items, or different fields of one card, both land. The same field
  changed on both sides clashes. Removed on one side and changed on the other
  clashes.
- Lists merge as sets and never clash.
- ADR sections at paragraph grain: two bullets edited apart both land; the same
  bullet rewritten on both sides clashes. At section grain, the first case
  clashed too.
- **Catching a call up is the same merge.** Pending changes are the items that
  differ from the starting commit; replaying them onto a moved branch gives the
  same result and clashes as a three-way merge. Firebase need hold only each
  changed item's id and new value.

## What broke

- A merge with no clash can still leave a wire pointing at a removed card, a
  card whose parent is gone, or a note pinned to nothing. A pass after the merge
  must turn those into clashes.
- `readAdr` / `writeAdr` in `desktop/src/modules/reader/ontology.ts` drop
  repeated Consequences bullets (0045 reads as 3 instead of 8), so the merge
  works on raw text. That is also a bug in the check today.
- Every term's definition is one paragraph, so two edits to one definition
  always go to a person.
