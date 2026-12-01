// codegraph: page canvas
// An entity's lifecycle drawn: its statuses, and each move between them as a
// box saying what sets it off, laid out by layOut. The graph draws it where
// the entity sits; the dictionary draws it on its own, the entity with it.
import { useEffect, useState } from 'react'
import type { Laid, Lifecycle, Pick } from './entity.js'

const R = 12

export const LifecycleDiagram = ({
  laid,
  lifecycle,
  lit,
  pick,
  onPick,
  id,
  entity,
}: {
  laid: Laid
  lifecycle: Lifecycle
  lit: Set<string>
  pick: Pick
  onPick: (pick: Pick) => void
  /** Names its arrow heads apart from another drawing's. */
  id: string
  /** Drawn at the top with its name, where nothing else draws the entity. */
  entity?: { name: string }
}) => {
  const picking = pick !== null
  const [out, setOut] = useState(false)
  // Everything starts on the entity and moves out to its place.
  useEffect(() => {
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setOut(true))))
    return () => cancelAnimationFrame(frame)
  }, [])
  const place = (x: number, y: number): React.CSSProperties => ({ transform: `translate(${out ? x : laid.hub.x}px, ${out ? y : laid.hub.y}px)` })
  const status = new Map(laid.statuses.map((s) => [s.name, s]))
  const choose = (next: Pick): void => onPick(pick && next && pick.kind === next.kind && pick.name === next.name ? null : next)
  const key = (next: Pick) => (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(next)
    }
  }
  const tip = `${id}-tip`
  const litTip = `${id}-tip-lit`
  const notches = lifecycle.statuses.length
  return (
    <g className={picking ? 'oe-diagram oe-diagram--picking' : 'oe-diagram'}>
      <defs>
        <marker id={tip} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 10 5 0 10z" className="oe-tip" />
        </marker>
        <marker id={litTip} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 10 5 0 10z" className="oe-tip oe-tip--lit" />
        </marker>
      </defs>
      {entity ? (
        <g className="oe-hub" transform={`translate(${laid.hub.x} ${laid.hub.y})`}>
          <circle className="oe-hub-ring" r={20} />
          {Array.from({ length: notches }, (_, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / notches
            return <line key={i} className="oe-hub-notch" x1={Math.cos(a) * 15} y1={Math.sin(a) * 15} x2={Math.cos(a) * 24} y2={Math.sin(a) * 24} />
          })}
          <circle className="oe-hub-dot" r={8} />
          <text className="oe-hub-name" y={40}>
            {entity.name}
          </text>
        </g>
      ) : null}
            <g className={out ? 'oe-edges oe-edges--out' : 'oe-edges'}>
              {status.has('new') ? <line className="oe-edge oe-edge--from-entity" x1={laid.hub.x} y1={laid.hub.y + 60} x2={status.get('new')!.x} y2={status.get('new')!.y - 26} /> : null}
              {laid.moves.flatMap((m) => {
                const move = lifecycle.moves.find((x) => x.name === m.name)!
                const on = lit.has(`move:${m.name}`)
                const line = (a: { x: number; y: number }, b: { x: number; y: number }, arrow: boolean, k: string) => {
                  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
                  const trim = arrow ? R + 4 : 0
                  return (
                    <line
                      key={k}
                      className={`oe-edge${m.built ? '' : ' oe-edge--unbuilt'}${on ? ' oe-edge--lit' : ''}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x - ((b.x - a.x) / d) * trim}
                      y2={b.y - ((b.y - a.y) / d) * trim}
                      markerEnd={arrow ? `url(#${on && picking ? litTip : tip})` : undefined}
                    />
                  )
                }
                return [
                  ...move.from.filter((s) => status.has(s)).map((s) => line(status.get(s)!, m, false, `${m.name}<${s}`)),
                  ...move.to.filter((s) => status.has(s)).map((s) => line(m, status.get(s)!, true, `${m.name}>${s}`)),
                ]
              })}
            </g>
            {laid.moves.map((m) => (
              <g
                key={m.name}
                className={`oe-move${m.built ? '' : ' oe-move--unbuilt'}${lit.has(`move:${m.name}`) ? ' oe-move--lit' : ''}`}
                style={place(m.x, m.y)}
                role="button"
                tabIndex={0}
                aria-label={`Move ${m.name}${m.lines.length ? `, ${m.lines.join(' ')}` : ''}`}
                aria-pressed={pick?.kind === 'move' && pick.name === m.name}
                onClick={() => choose({ kind: 'move', name: m.name })}
                onKeyDown={key({ kind: 'move', name: m.name })}
              >
                <rect x={-m.w / 2} y={-m.h / 2} width={m.w} height={m.h} />
                <text className="oe-move-name" y={-m.h / 2 + 16}>
                  {m.name}
                </text>
                {m.lines.map((l, i) => (
                  <text key={l} className="oe-move-by" y={-m.h / 2 + 31 + i * 13}>
                    {l}
                  </text>
                ))}
              </g>
            ))}
            {laid.statuses.map((s) => (
              <g
                key={s.name}
                className={`oe-status${s.isNew ? ' oe-status--new' : ''}${s.end ? ' oe-status--end' : ''}${lit.has(`status:${s.name}`) ? ' oe-status--lit' : ''}`}
                style={place(s.x, s.y)}
                role={s.isNew ? undefined : 'button'}
                tabIndex={s.isNew ? undefined : 0}
                aria-label={s.isNew ? 'new: a record not made yet' : `Status ${s.name}${s.end ? ', an end' : ''}`}
                aria-pressed={s.isNew ? undefined : pick?.kind === 'status' && pick.name === s.name}
                onClick={s.isNew ? undefined : () => choose({ kind: 'status', name: s.name })}
                onKeyDown={s.isNew ? undefined : key({ kind: 'status', name: s.name })}
              >
                {s.end ? <circle className="oe-status-end" r={R + 5} /> : null}
                <circle className="oe-status-dot" r={s.isNew ? 7 : R} />
                <text y={s.isNew ? -15 : s.end ? -24 : -19}>{s.name}</text>
              </g>
            ))}
            <text className={out ? 'oe-field oe-field--out' : 'oe-field'} x={laid.hub.x} y={laid.hub.y + 52}>
              status held in {lifecycle.field || '—'}
            </text>
    </g>
  )
}
