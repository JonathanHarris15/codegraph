// codegraph: page canvas
// A small map of the architecture beside an opened entity (ADR 0043): every
// container of its repo, and in them the cards the entity lives across, the
// triggers and pages that set its moves off, the features that call them, the
// module that keeps it and its store, and the ones that only read it. The rest
// of the map is there in grey, so its place in the whole can be seen.
import type { EntityShown, Pick } from './entity.js'

type Box = { x: number; y: number; w: number; h: number }
type Role = 'moves' | 'reads'
type Card = { id: string; name: string; kind: string; role: Role; compares: boolean } & Box

const WIDTH = 326
const ROW = 22
const BLOCK = 18
const COLUMNS = [
  { kinds: ['trigger', 'page'], x: 12, w: 88 },
  { kinds: ['feature'], x: 108, w: 96 },
  { kinds: ['module'], x: 212, w: 106 },
]

const fit = (name: string, w: number): string => {
  const most = Math.floor((w - 16) / 5.5)
  return name.length > most ? `${name.slice(0, most - 1)}…` : name
}

/** Where everything on the small map goes. */
const lay = (shown: EntityShown) => {
  const e = shown.entity!
  const kindOf = new Map(shown.components.map((c) => [c.id, c.kind]))
  const movers = new Set(e.moves.flatMap((m) => m.features))
  const starters = (ids: Set<string>) =>
    shown.wires.filter((w) => ids.has(w.to) && ['trigger', 'page'].includes(kindOf.get(w.from) ?? '')).map((w) => w.from)
  const moving = new Set([...movers, ...e.moves.flatMap((m) => [...m.triggers, ...m.pages]), e.keeper].filter(Boolean))
  const readers = new Set(e.readers.filter((r) => !moving.has(r)))
  for (const s of starters(readers)) if (!moving.has(s)) readers.add(s)
  // A card that compares its status outside the keeping module shows, marked, even when it touches nothing else of it.
  const compares = new Set(e.compared.map((c) => c.card).filter(Boolean))
  const role = (id: string): Role | null => (moving.has(id) ? 'moves' : readers.has(id) || compares.has(id) ? 'reads' : null)

  const cards: Card[] = []
  const frames: ({ id: string; name: string; faint: boolean; others: number; title: string } & Box)[] = []
  const faint = shown.containers.filter(
    (c) => !shown.components.some((x) => x.container === c.name && role(x.id)) && !shown.stores.some((s) => s.container === c.name && s.id === e.store),
  )
  let y = 6
  // Containers it never touches: small and grey, along the top.
  if (faint.length) {
    const per = Math.min(3, faint.length)
    const w = (WIDTH - 12 - (per - 1) * 8) / per
    faint.forEach((c, i) => {
      const col = i % per
      const row = Math.floor(i / per)
      const others = shown.components.filter((x) => x.container === c.name).length + shown.stores.filter((s) => s.container === c.name).length
      frames.push({ id: c.id, name: c.name, title: c.name, faint: true, others, x: 6 + col * (w + 8), y: y + row * 46, w, h: 38 })
    })
    y += Math.ceil(faint.length / per) * 46 + 4
  }
  for (const c of shown.containers.filter((c) => !faint.includes(c))) {
    const mine = shown.components.filter((x) => x.container === c.name && role(x.id))
    const others = shown.components.filter((x) => x.container === c.name && !role(x.id)).length
    const stores = shown.stores.filter((s) => s.container === c.name)
    const top = y + 22
    let rows = 0
    if (mine.length) {
      for (const col of COLUMNS) {
        const here = mine
          .filter((x) => col.kinds.includes(x.kind))
          .sort((a, b) => (role(a.id) === role(b.id) ? 0 : role(a.id) === 'moves' ? -1 : 1) || a.name.localeCompare(b.name))
        here.forEach((x, i) => cards.push({ id: x.id, name: x.name, kind: x.kind, role: role(x.id)!, compares: compares.has(x.id), x: col.x, y: top + i * ROW, w: col.w, h: BLOCK }))
        rows = Math.max(rows, here.length)
      }
    }
    const kept = stores.filter((s) => s.id === e.store)
    kept.forEach((s, i) => cards.push({ id: s.id, name: s.path, kind: 'store', role: 'moves', compares: false, x: 12 + i * 104, y: top + rows * ROW, w: 96, h: BLOCK }))
    if (kept.length) rows += 1
    const unseen = others + stores.length - kept.length
    const h = 22 + rows * ROW + (unseen ? 20 : 4)
    frames.push({ id: c.id, name: c.name, title: c.name, faint: false, others: unseen, x: 6, y, w: WIDTH - 12, h })
    y += h + 10
  }
  return { cards, frames, height: y }
}

/** How big the small map is, in its own units, to fit a canvas round it. */
export const cardsMapSize = (shown: EntityShown): { w: number; h: number } => ({ w: WIDTH, h: shown.entity ? lay(shown).height : 0 })

export const CardsMap = ({
  shown,
  term,
  lit,
  picking,
  onPick,
  inside = false,
}: {
  shown: EntityShown
  term: string
  lit: Set<string>
  picking: boolean
  onPick: (pick: Pick) => void
  /** Drawn inside a canvas of its own, as a group, not a picture of its own size. */
  inside?: boolean
}) => {
  if (!shown.entity) return null
  const { cards, frames, height } = lay(shown)
  const at = new Map(cards.map((c) => [c.id, c]))
  const wires = shown.wires.filter((w) => at.has(w.from) && at.has(w.to))
  const word = term.toLowerCase()
  const Holder = inside ? 'g' : 'svg'
  return (
    <Holder className={picking ? 'oc-map oc-map--picking' : 'oc-map'} {...(inside ? {} : { viewBox: `0 0 ${WIDTH} ${height}`, role: 'group', 'aria-label': `Where a ${word} lives in the architecture` })}>
      <defs>
        <marker id="oc-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 10 5 0 10z" className="oc-tip" />
        </marker>
      </defs>
      {frames.map((f) => (
        <g key={f.id} className={f.faint ? 'oc-frame oc-frame--faint' : 'oc-frame'}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} />
          <text className="oc-frame-name" x={f.x + 6} y={f.y + 12}>
            {fit(f.title.toUpperCase(), f.w)}
          </text>
          {f.faint ? (
            <text className="oc-others" x={f.x + 6} y={f.y + 29}>
              {f.others} {f.others === 1 ? 'card' : 'cards'}
            </text>
          ) : f.others ? (
            <text className="oc-others" x={f.x + 6} y={f.y + f.h - 7}>
              + {f.others} more that never touch a {word}
            </text>
          ) : null}
        </g>
      ))}
      {wires.map((w) => {
        const a = at.get(w.from)!
        const b = at.get(w.to)!
        const down = b.y > a.y + BLOCK && b.x < a.x + a.w / 2
        const [x1, y1, x2, y2] = down ? [a.x + a.w / 2, a.y + BLOCK, b.x + b.w, b.y + BLOCK / 2] : [a.x + a.w, a.y + BLOCK / 2, b.x, b.y + BLOCK / 2]
        const d = down ? `M${x1} ${y1} C ${x1} ${y2} ${x1} ${y2} ${x2} ${y2}` : `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`
        const on = picking && lit.has(`card:${w.from}`) && lit.has(`card:${w.to}`)
        const reads = a.role === 'reads' || b.role === 'reads'
        return <path key={`${w.from}>${w.to}`} d={d} className={`oc-wire${reads ? ' oc-wire--reads' : ''}${on ? ' oc-wire--lit' : ''}`} markerEnd="url(#oc-tip)" />
      })}
      {cards.map((c) => (
        <g
          key={c.id}
          className={`oc-card oc-card--${c.role === 'reads' ? 'reads' : c.kind}${lit.has(`card:${c.id}`) ? ' oc-card--lit' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={`${c.kind} ${c.name}${c.role === 'reads' && !c.compares ? ', only reads it' : ''}${c.compares ? ', compares its status' : ''}`}
          aria-pressed={lit.has(`card:${c.id}`)}
          onClick={() => onPick({ kind: 'card', name: c.id })}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick({ kind: 'card', name: c.id }))}
        >
          <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={c.kind === 'store' ? BLOCK / 2 : 0} />
          <circle className="oc-dot" cx={c.x + 7} cy={c.y + BLOCK / 2} r={2.5} />
          <text x={c.x + 13} y={c.y + 12.5}>
            {fit(c.name, c.compares ? c.w - 10 : c.w)}
          </text>
          {c.compares ? (
            <text className="oc-compares" x={c.x + c.w - 9} y={c.y + 12.5}>
              ≠
            </text>
          ) : null}
        </g>
      ))}
    </Holder>
  )
}
