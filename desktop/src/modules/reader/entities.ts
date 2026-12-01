// codegraph: module reader
import type { Facts } from './build.js'
import { storeNamed, type Entity, type MoveInCode } from './schema.js'

/** Each term with a lifecycle, laid over the map read from the code
 *  (ADR 0043): the store it names, the module that keeps it, where each move
 *  is tagged in that module, and what sets each move off. A move is called by
 *  a feature that takes its name from the keeper; the triggers and pages that
 *  start or ask those features set it off too. A piece that reaches the
 *  keeper but calls no move only reads it. */
export const readEntities = (facts: Facts): Entity[] => {
  const { map, tagsOf, componentOf, links } = facts
  const kindOf = new Map(map.components.map((c) => [c.id, c.kind]))
  const startedBy = (feature: string, kind: 'trigger' | 'page'): string[] =>
    map.wires.filter((w) => w.to === feature && kindOf.get(w.from) === kind).map((w) => w.from)
  const sorted = (ids: Iterable<string>): string[] => [...new Set(ids)].sort()

  return map.ontology.terms.flatMap((term): Entity[] => {
    if (!term.lifecycle) return []
    const store = term.store ? storeNamed(map.stores, term.store) : undefined
    const keeper = store?.keeper ?? ''
    const tagged = [...tagsOf].flatMap(([file, tags]) =>
      componentOf.get(file)?.id === keeper ? tags.moves.map((m) => ({ ...m, file })) : [],
    )
    const moves = term.lifecycle.moves.map((move): MoveInCode => {
      const tag = keeper ? tagged.find((t) => t.name === move.name) : undefined
      const features = tag
        ? sorted(links.filter((l) => l.to.id === keeper && l.from.kind === 'feature' && l.names.includes(move.name)).map((l) => l.from.id))
        : []
      return {
        ...move,
        at: tag ? { file: tag.file, line: tag.line } : null,
        features,
        triggers: sorted(features.flatMap((f) => startedBy(f, 'trigger'))),
        pages: sorted(features.flatMap((f) => startedBy(f, 'page'))),
      }
    })
    const movers = new Set(moves.flatMap((m) => m.features))
    const readers = keeper ? sorted(map.wires.filter((w) => w.to === keeper && kindOf.has(w.from) && !movers.has(w.from)).map((w) => w.from)) : []
    return [{ term: term.name, store: store?.id ?? '', keeper, field: term.lifecycle.field, statuses: term.lifecycle.statuses, moves, readers }]
  })
}
