// codegraph: module reader
import type { Facts, Mismatch } from './build.js'
import { moveWords } from './ontology.js'

/** `new` stands for a record not yet made: moves start there, none end there. */
const NEW = 'new'

const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.includes(x))

/** Where the code and the lifecycles of its entities do not fit (ADR 0043):
 *  a lifecycle that does not hold together, a field its store does not have
 *  or allow, and a move tag that is outside the keeping module, not in the
 *  lifecycle, says other statuses than it, or is written twice. A move the
 *  lifecycle lists and no tag says is not built yet, and is not told. */
export const checkLifecycles = (facts: Facts, add: (m: Mismatch) => void): void => {
  const { map, tagsOf, componentOf } = facts
  const terms = map.ontology.terms.filter((t) => t.lifecycle && !t.borrowed)

  for (const term of terms) {
    const l = term.lifecycle!
    const at = { file: term.file, line: 1 }
    const word = term.name.toLowerCase()
    const statuses = new Set(l.statuses.map((s) => s.name))
    if (!term.store) add({ ...at, says: `${term.name} has a lifecycle but names no store; a lifecycle belongs to the module that keeps its store.` })

    for (const m of l.moves) {
      for (const s of m.from)
        if (s !== NEW && !statuses.has(s)) add({ ...at, says: `${term.name}'s move ${m.name} goes from ${s}, which is not one of its statuses.` })
      for (const s of m.to)
        if (s === NEW) add({ ...at, says: `${term.name}'s move ${m.name} goes to new, which stands for a ${word} not yet made; nothing moves back to it.` })
        else if (!statuses.has(s)) add({ ...at, says: `${term.name}'s move ${m.name} goes to ${s}, which is not one of its statuses.` })
    }
    for (const s of l.statuses) {
      const into = l.moves.filter((m) => m.to.includes(s.name))
      const out = l.moves.filter((m) => m.from.includes(s.name))
      if (!into.length) add({ ...at, says: `Nothing moves a ${word} into ${s.name}. Add the move that does, or take the status away.` })
      if (!out.length && !s.end) add({ ...at, says: `Nothing moves a ${word} out of ${s.name}, and it is not an end. Add the move out, or mark it an end.` })
      if (out.length && s.end)
        add({ ...at, says: `${s.name} is an end, but ${out.map((m) => m.name).join(' and ')} ${out.length > 1 ? 'move' : 'moves'} a ${word} out of it.` })
    }

    // The field is one its store has, and allows just the statuses the lifecycle has.
    const entity = map.entities.find((e) => e.term === term.name)
    const store = map.stores.find((s) => s.id === entity?.store)
    if (!store?.shape || !l.field) continue
    const field = store.shape.fields.find((f) => f.name === l.field)
    if (!field) {
      if (store.shape.fixed) add({ ...at, says: `${term.name}'s status is held in ${l.field}, which the store ${store.path} does not have.` })
      continue
    }
    if (field.holds.kind !== 'one of') continue
    const allowed = field.holds.choices
    for (const c of allowed)
      if (!statuses.has(c)) add({ ...at, says: `The field ${l.field} of ${store.path} allows ${c}, which the lifecycle of ${term.name} has no status for.` })
    for (const s of statuses)
      if (!allowed.includes(s)) add({ ...at, says: `The lifecycle of ${term.name} has the status ${s}, which the field ${l.field} of ${store.path} does not allow.` })
  }

  // Each move tag, held to the lifecycle of an entity its module keeps.
  const keepers = [...new Set(map.entities.map((e) => e.keeper).filter(Boolean))].map((id) => map.components.find((c) => c.id === id)!.name)
  const tagged = new Set<string>()
  for (const [path, tags] of tagsOf)
    for (const tag of tags.moves) {
      const at = { file: path, line: tag.line }
      const component = componentOf.get(path)
      const kept = map.entities.filter((e) => e.keeper && e.keeper === component?.id)
      if (!component || !kept.length) {
        add({
          ...at,
          says: `The move ${tag.name} is tagged in ${component ? `${component.kind} ${component.name}` : path}; a move is written in a module that keeps an entity${keepers.length ? `, like ${keepers.join(' or ')}` : ''}.`,
        })
        continue
      }
      const owner = kept.find((e) => terms.find((t) => t.name === e.term)?.lifecycle?.moves.some((m) => m.name === tag.name))
      if (!owner) {
        add({ ...at, says: `The move ${tag.name} is not in the lifecycle of ${kept.map((e) => e.term).join(' or ')}. Add it to the term, or take the tag away.` })
        continue
      }
      const key = `${owner.term}:${tag.name}`
      if (tagged.has(key)) {
        add({ ...at, says: `The move ${tag.name} is tagged twice; it is one function, tagged once.` })
        continue
      }
      tagged.add(key)
      const move = terms.find((t) => t.name === owner.term)!.lifecycle!.moves.find((m) => m.name === tag.name)!
      if (!same(move.from, tag.from) || !same(move.to, tag.to))
        add({ ...at, says: `The move ${tag.name} is tagged ${moveWords(tag)}; the lifecycle of ${owner.term} says ${moveWords(move)}.` })
    }
}
