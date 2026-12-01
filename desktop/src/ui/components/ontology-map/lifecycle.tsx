// codegraph: page canvas
// A term's lifecycle in its entry (ADR 0043): the field that holds the
// status, the statuses as a row to pick from, and the moves as a table, each
// written to the term's file like any other field.
import { Diamond, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NEW, setOffWords, type EntityShown, type Lifecycle, type Pick } from './entity.js'

type Props = {
  lifecycle: Lifecycle | null
  /** The term has a store, so its records can have a lifecycle. */
  kept: boolean
  locked: boolean
  onChange: (lifecycle: Lifecycle | null) => void
  /** The entity as its code has it, when it has been read: says what sets
   *  each move off, and which are not built yet. */
  entity?: EntityShown['entity']
  nameOf?: (id: string) => string
  pick?: Pick
  lit?: Set<string>
  onPick?: (pick: Pick) => void
}

/** A name typed in, changed when the person leaves the field. */
const NameField = ({ value, label, onDone }: { value: string; label: string; onDone: (name: string) => void }) => {
  const [name, setName] = useState(value)
  useEffect(() => setName(value), [value])
  return (
    <input
      className="ds-input od-inline od-mono"
      aria-label={label}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => (name.trim() && name.trim() !== value ? onDone(name.trim()) : setName(value))}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

/** Statuses a move goes from or to, as chips, with another picked from a list. */
const Ends = ({ values, choices, label, locked, onChange }: { values: string[]; choices: string[]; label: string; locked: boolean; onChange: (v: string[]) => void }) => (
  <div className="ol-ends">
    {values.map((s) => (
      <span key={s} className={s === NEW ? 'ol-end ol-end--new' : 'ol-end'}>
        {s}
        {locked ? null : (
          <button type="button" className="od-chip-x" aria-label={`Take ${s} out of ${label}`} onClick={() => onChange(values.filter((v) => v !== s))}>
            <X size={10} />
          </button>
        )}
      </span>
    ))}
    {locked || choices.every((c) => values.includes(c)) ? null : (
      <select className="ds-input ol-add-end" aria-label={`Add to ${label}`} value="" onChange={(e) => e.target.value && onChange([...values, e.target.value])}>
        <option value="">+</option>
        {choices
          .filter((c) => !values.includes(c))
          .map((c) => (
            <option key={c}>{c}</option>
          ))}
      </select>
    )}
  </div>
)

export const LifecycleSection = ({ lifecycle, kept, locked, onChange, entity, nameOf = (id) => id.split(':').pop() ?? id, pick = null, lit, onPick = () => {} }: Props) => {
  const [status, setStatus] = useState('')
  const [move, setMove] = useState('')
  if (!lifecycle) {
    if (locked || !kept) return null
    return (
      <section className="od-section ol" aria-label="Lifecycle">
        <span className="ds-label">Lifecycle</span>
        <p className="od-quiet">A term whose records change over time in a set way is an entity: say the statuses a record can be in, and the moves between them.</p>
        <button type="button" className="ds-button ol-start" onClick={() => onChange({ field: 'status', statuses: [], moves: [] })}>
          <Plus size={14} aria-hidden="true" /> Give it a lifecycle
        </button>
      </section>
    )
  }
  const set = (change: Partial<Lifecycle>): void => onChange({ ...lifecycle, ...change })
  const names = lifecycle.statuses.map((s) => s.name)
  const picked = pick?.kind === 'status' ? lifecycle.statuses.find((s) => s.name === pick.name) : undefined
  const pickedMove = pick?.kind === 'move' ? lifecycle.moves.find((m) => m.name === pick.name) : undefined
  const codeOf = (name: string) => entity?.moves.find((m) => m.name === name)
  const dim = (key: string): string => (lit && lit.size && !lit.has(key) ? ' ol-dim' : '')
  const choose = (next: Pick): void => onPick(pick && next && pick.kind === next.kind && pick.name === next.name ? null : next)
  const rename = (from: string, to: string): void =>
    set({
      statuses: lifecycle.statuses.map((s) => (s.name === from ? { ...s, name: to } : s)),
      moves: lifecycle.moves.map((m) => ({ ...m, from: m.from.map((s) => (s === from ? to : s)), to: m.to.map((s) => (s === from ? to : s)) })),
    })

  return (
    <section className="od-section ol" aria-label="Lifecycle">
      <div className="ol-head">
        <span className="ds-label">Lifecycle</span>
        <label className="ol-field">
          <span className="od-quiet">status held in</span>
          <input className="ds-input od-inline od-mono" aria-label="Field that holds the status" readOnly={locked} value={lifecycle.field} placeholder="status" onChange={(e) => set({ field: e.target.value })} />
        </label>
      </div>

      <div className="ol-statuses" role="group" aria-label="Statuses">
        <span className="ol-status ol-status--new" title="A record not made yet">
          {NEW}
        </span>
        {lifecycle.statuses.map((s) => (
          <button
            key={s.name}
            type="button"
            className={`ol-status${s.end ? ' ol-status--end' : ''}${dim(`status:${s.name}`)}`}
            aria-pressed={picked?.name === s.name}
            onClick={() => choose({ kind: 'status', name: s.name })}
          >
            {s.name}
          </button>
        ))}
        {locked ? null : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const name = status.trim()
              if (name && name !== NEW && !names.includes(name)) {
                set({ statuses: [...lifecycle.statuses, { name, says: '', end: false }] })
                onPick({ kind: 'status', name })
              }
              setStatus('')
            }}
          >
            <input className="ds-input od-chip-input" aria-label="Add a status" placeholder="+ status" value={status} onChange={(e) => setStatus(e.target.value)} />
          </form>
        )}
      </div>

      {picked ? (
        <div className="ol-picked">
          <div className="ol-picked-head">
            {locked ? <code>{picked.name}</code> : <NameField value={picked.name} label="Status" onDone={(to) => (names.includes(to) ? undefined : (rename(picked.name, to), onPick({ kind: 'status', name: to })))} />}
            <label className="ol-endbox">
              <input
                type="checkbox"
                disabled={locked}
                checked={picked.end}
                onChange={(e) => set({ statuses: lifecycle.statuses.map((s) => (s.name === picked.name ? { ...s, end: e.target.checked } : s)) })}
              />
              An end: nothing moves out of it
            </label>
            {locked ? null : (
              <button
                type="button"
                className="ds-button ds-button--bare"
                aria-label={`Take away ${picked.name}`}
                onClick={() => {
                  set({
                    statuses: lifecycle.statuses.filter((s) => s.name !== picked.name),
                    moves: lifecycle.moves.map((m) => ({ ...m, from: m.from.filter((s) => s !== picked.name), to: m.to.filter((s) => s !== picked.name) })),
                  })
                  onPick(null)
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
          <textarea
            className="ds-input od-prose"
            rows={2}
            aria-label={`What ${picked.name} means`}
            readOnly={locked}
            value={picked.says}
            placeholder={`Say what a record that is ${picked.name} is, in one sentence.`}
            onChange={(e) => set({ statuses: lifecycle.statuses.map((s) => (s.name === picked.name ? { ...s, says: e.target.value } : s)) })}
          />
        </div>
      ) : pickedMove ? (
        <p className="ol-says">
          <code>{pickedMove.name}</code> takes a record from {pickedMove.from.join(' or ') || 'nowhere yet'} to {pickedMove.to.join(' or ') || 'nowhere yet'}.{' '}
          {codeOf(pickedMove.name)?.at ? (
            <>
              Written at <code>{`${codeOf(pickedMove.name)!.at!.file}:${codeOf(pickedMove.name)!.at!.line}`}</code>.
            </>
          ) : entity ? (
            'No move tag in the code says it yet, so it is not built.'
          ) : null}
        </p>
      ) : (
        <p className="ol-says od-quiet">{lifecycle.statuses.length ? 'Pick a status to say what it means.' : 'Add the statuses a record can be in.'}</p>
      )}

      <div className="ol-moves-head">
        <span className="ds-label">Moves</span>
        {entity ? <span className="od-quiet">and what sets each off</span> : null}
      </div>
      <ul className="ol-moves" aria-label="Moves">
        {lifecycle.moves.map((m, i) => {
          const words = setOffWords(codeOf(m.name), nameOf)
          const change = (c: Partial<typeof m>): void => set({ moves: lifecycle.moves.map((x, j) => (j === i ? { ...x, ...c } : x)) })
          return (
            <li key={`${m.name}-${i}`} className={`ol-move${pickedMove?.name === m.name ? ' ol-move--picked' : ''}${dim(`move:${m.name}`)}`}>
              <button type="button" className="ol-move-pick" aria-pressed={pickedMove?.name === m.name} aria-label={`Pick ${m.name}`} onClick={() => choose({ kind: 'move', name: m.name })}>
                <Diamond size={10} aria-hidden="true" />
              </button>
              {locked ? <code className="ol-move-name">{m.name}</code> : <NameField value={m.name} label="Move" onDone={(name) => change({ name })} />}
              {locked ? <span /> : (
                <button type="button" className="ds-button ds-button--bare" aria-label={`Take away ${m.name}`} onClick={() => set({ moves: lifecycle.moves.filter((_, j) => j !== i) })}>
                  <X size={12} />
                </button>
              )}
              {words.length ? <span className={codeOf(m.name)?.at ? 'ol-setoff' : 'ol-setoff ol-setoff--unbuilt'}>{words.join(' ')}</span> : null}
              <div className="ol-route">
                <Ends values={m.from} choices={[NEW, ...names]} label={`where ${m.name} starts`} locked={locked} onChange={(from) => change({ from })} />
                <span className="ol-arrow" aria-hidden="true">→</span>
                <Ends values={m.to} choices={names} label={`where ${m.name} lands`} locked={locked} onChange={(to) => change({ to })} />
              </div>
            </li>
          )
        })}
      </ul>
      {locked ? null : (
        <form
          className="ol-add-move"
          onSubmit={(e) => {
            e.preventDefault()
            const name = move.trim()
            if (name && !lifecycle.moves.some((m) => m.name === name)) set({ moves: [...lifecycle.moves, { name, from: [], to: [] }] })
            setMove('')
          }}
        >
          <input className="ds-input od-mono" aria-label="Add a move" placeholder="+ Add a move, by its function's name" value={move} onChange={(e) => setMove(e.target.value)} />
        </form>
      )}
    </section>
  )
}
