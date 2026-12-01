// codegraph: page canvas
// An entity opened on the ontology map (ADR 0043): where its statuses and
// moves bloom out to, and what picking one of them lights, on the graph, in
// the small map of its cards and in its entry.
import type { EntityShown } from '../../../features/show-entity.js' // codegraph: wire shows the entity it returns
import type { Lifecycle, MoveInCode } from './model.js'

export type { EntityShown, Lifecycle, MoveInCode }

/** What a person has picked in an entity: a status, a move, or one of the
 *  cards it lives across, by its id. */
export type Pick = { kind: 'status' | 'move' | 'card'; name: string } | null

/** `new` stands for a record not yet made. */
export const NEW = 'new'

export type LaidStatus = { name: string; x: number; y: number; end: boolean; isNew: boolean }
export type LaidMove = { name: string; x: number; y: number; w: number; h: number; lines: string[]; built: boolean }
export type Laid = { statuses: LaidStatus[]; moves: LaidMove[]; hub: { x: number; y: number }; bounds: { x: number; y: number; w: number; h: number } }

// Room enough that no move crowds another, or the statuses it joins.
const ROW = 250
const COLUMN = 460
/** A status's dot, and its name above it, as a box the moves keep clear of. */
const STATUS_BOX = { w: 130, h: 64, up: 14 }
/** How far moves keep from each other, and from the statuses they sit between. */
const GAP = 48
const STATUS_GAP = 16

/** What sets a move off, in a line or two under its name; '' lines when the
 *  code is not read. */
export const setOffWords = (move: MoveInCode | undefined, nameOf: (id: string) => string): string[] => {
  if (!move) return []
  if (!move.at) return ['not built']
  const starts = [...move.triggers, ...move.pages].map(nameOf)
  const features = move.features.map(nameOf)
  if (!features.length) return ['called by no feature']
  if (!starts.length) return [features.join(', ')]
  return starts.length + features.length > 2 ? [starts.join(', '), `› ${features.join(', ')}`] : [`${starts[0]} › ${features[0]}`]
}

/** Where each status and move of a lifecycle sits, round the entity at the
 *  top left: statuses in rows by how many moves they are from `new`, each
 *  move between the statuses it joins, pushed clear of the rest. */
export const layOut = (lifecycle: Lifecycle, linesOf: (move: string) => string[], built: (move: string) => boolean): Laid => {
  const moves = lifecycle.moves
  const named = lifecycle.statuses.map((s) => s.name)
  // Statuses a move names that the lifecycle does not list still show; the check says what is wrong.
  const mentioned = moves.flatMap((m) => [...m.from, ...m.to]).filter((s) => s !== NEW && !named.includes(s))
  const all = [...(moves.some((m) => m.from.includes(NEW)) ? [NEW] : []), ...named, ...new Set(mentioned)]

  // How far each status is from where records start.
  const layer = new Map<string, number>()
  const roots = all.includes(NEW) ? [NEW] : all.filter((s) => !moves.some((m) => m.to.includes(s) && !m.from.includes(s))).slice(0, 1)
  const queue = (roots.length ? roots : all.slice(0, 1)).map((s) => ({ s, d: 0 }))
  while (queue.length) {
    const { s, d } = queue.shift()!
    if (layer.has(s)) continue
    layer.set(s, d)
    for (const m of moves) if (m.from.includes(s)) for (const t of m.to) if (!layer.has(t)) queue.push({ s: t, d: d + 1 })
  }
  const deepest = Math.max(0, ...layer.values())
  for (const s of all) if (!layer.has(s)) layer.set(s, deepest + 1)

  // Each row in order, each status under the average of the ones that move into it.
  const x = new Map<string, number>()
  const rows = Math.max(...layer.values()) + 1
  for (let r = 0; r < rows; r++) {
    const row = all.filter((s) => layer.get(s) === r)
    const pull = (s: string): number => {
      const from = moves.filter((m) => m.to.includes(s)).flatMap((m) => m.from).filter((f) => x.has(f) && (layer.get(f) ?? r) < r)
      return from.length ? from.reduce((sum, f) => sum + x.get(f)!, 0) / from.length : 0
    }
    row
      .map((s, i) => ({ s, i, at: pull(s) }))
      .sort((a, b) => a.at - b.at || a.i - b.i)
      .forEach(({ s }, i) => x.set(s, (i - (row.length - 1) / 2) * COLUMN))
  }
  const statuses: LaidStatus[] = all.map((s) => ({
    name: s,
    x: x.get(s)!,
    y: layer.get(s)! * ROW,
    end: lifecycle.statuses.some((t) => t.name === s && t.end),
    isNew: s === NEW,
  }))
  const at = new Map(statuses.map((s) => [s.name, s]))

  // Each move starts between everything it joins, then is pushed clear.
  const laid: (LaidMove & { hx: number; hy: number })[] = moves.map((m) => {
    const ends = [...m.from, ...m.to].map((s) => at.get(s)).filter((s): s is LaidStatus => Boolean(s))
    const cx = ends.length ? ends.reduce((sum, s) => sum + s.x, 0) / ends.length : 0
    const cy = ends.length ? ends.reduce((sum, s) => sum + s.y, 0) / ends.length : 0
    const same = ends.length > 0 && ends.every((s) => s === ends[0])
    // A move back toward where records start sits off to the side, clear of the moves going on.
    const depth = (names: string[]): number => Math.max(-1, ...names.map((n) => layer.get(n) ?? -1))
    const back = depth(m.to) < depth(m.from) ? COLUMN * 0.4 : 0
    const lines = linesOf(m.name)
    const w = Math.max(m.name.length * 7.4 + 22, ...lines.map((l) => l.length * 6.3 + 18))
    const h = 24 + lines.length * 13
    const x = cx + (same ? 120 : 0) + back
    return { name: m.name, x, y: cy, w, h, lines, built: built(m.name), hx: x, hy: cy }
  })
  const push = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, bothMove: boolean, i: number): void => {
    const gap = bothMove ? GAP : STATUS_GAP
    const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x)
    const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y)
    if (ox <= 0 || oy <= 0) return
    const share = bothMove ? 0.5 : 1
    // Out along the shorter way; a tie is broken by the move's place in the list.
    if (ox < oy) {
      const d = (a.x === b.x ? (i % 2 ? 1 : -1) : Math.sign(a.x - b.x)) * ox * share
      a.x += d
      if (bothMove) b.x -= d
    } else {
      const d = (a.y === b.y ? (i % 2 ? 1 : -1) : Math.sign(a.y - b.y)) * oy * share
      a.y += d
      if (bothMove) b.y -= d
    }
  }
  for (let round = 0; round < 160; round++) {
    laid.forEach((a, i) => {
      for (const s of statuses) push(a, { x: s.x, y: s.y - STATUS_BOX.up, w: STATUS_BOX.w, h: STATUS_BOX.h }, false, i)
      for (let j = i + 1; j < laid.length; j++) push(a, laid[j]!, true, i)
      // and a little back toward where it belongs
      a.x += (a.hx - a.x) * 0.02
      a.y += (a.hy - a.y) * 0.02
    })
  }
  // Last, only pushing apart, so nothing is left touching once the pull home stops.
  for (let round = 0; round < 60; round++)
    laid.forEach((a, i) => {
      for (const s of statuses) push(a, { x: s.x, y: s.y - STATUS_BOX.up, w: STATUS_BOX.w, h: STATUS_BOX.h }, false, i)
      for (let j = i + 1; j < laid.length; j++) push(a, laid[j]!, true, i)
    })

  const xs = [...statuses.map((s) => s.x), ...laid.flatMap((m) => [m.x - m.w / 2, m.x + m.w / 2])]
  // The entity itself sits above where its records start, so its lifecycle grows down out of it.
  const first = at.get(NEW) ?? statuses.find((st) => st.y === 0)
  const hub = { x: first?.x ?? 0, y: -210 }
  const top = Math.min(hub.y - 50, ...laid.map((m) => m.y - m.h / 2))
  const left = Math.min(...xs) - STATUS_BOX.w / 2
  const right = Math.max(...xs) + STATUS_BOX.w / 2
  const bottom = Math.max(...statuses.map((s) => s.y + 30), ...laid.map((m) => m.y + m.h / 2)) + 20
  return {
    statuses,
    moves: laid.map(({ hx: _hx, hy: _hy, ...m }) => m),
    hub,
    bounds: { x: left, y: top, w: right - left, h: bottom - top },
  }
}

/** The moves a pick runs: a status's moves in and out, the move itself, or
 *  the moves a card sets off. The keeping module and its store run them all. */
export const movesOf = (pick: Pick, lifecycle: Lifecycle, entity: EntityShown['entity']): string[] => {
  if (!pick) return []
  if (pick.kind === 'move') return [pick.name]
  if (pick.kind === 'status') return lifecycle.moves.filter((m) => m.from.includes(pick.name) || m.to.includes(pick.name)).map((m) => m.name)
  if (!entity) return []
  if (pick.name === entity.keeper || pick.name === entity.store) return entity.moves.filter((m) => m.at).map((m) => m.name)
  return entity.moves.filter((m) => [...m.features, ...m.triggers, ...m.pages].includes(pick.name)).map((m) => m.name)
}

/** Everything a pick lights: `status:`, `move:` and `card:` keys. */
export const lightsOf = (pick: Pick, lifecycle: Lifecycle, entity: EntityShown['entity']): Set<string> => {
  const lit = new Set<string>()
  if (!pick) return lit
  lit.add(`${pick.kind}:${pick.name}`)
  for (const name of movesOf(pick, lifecycle, entity)) {
    lit.add(`move:${name}`)
    const move = lifecycle.moves.find((m) => m.name === name)
    for (const s of [...(move?.from ?? []), ...(move?.to ?? [])]) lit.add(`status:${s}`)
    const code = entity?.moves.find((m) => m.name === name)
    if (!code?.at) continue
    for (const id of [...code.features, ...code.triggers, ...code.pages, entity!.keeper, entity!.store]) if (id) lit.add(`card:${id}`)
  }
  return lit
}
