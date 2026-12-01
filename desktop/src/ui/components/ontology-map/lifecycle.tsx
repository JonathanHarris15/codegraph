// codegraph: page canvas
// A term's lifecycle in its entry (ADR 0043): the field that holds the
// status, the statuses as a row to pick from, and the moves as a table, each
// written to the term's file like any other field.
import { Pencil, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NEW, type EntityShown, type Lifecycle, type MoveInCode, type Pick } from './entity.js'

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

/** The statuses a move goes from or to, read as words: `cutting or tagging`. */
const Statuses = ({ names }: { names: string[] }) =>
  names.length ? (
    <span className="ol-ends">
      {names.map((n, i) => (
        <span key={n} className="ol-ends-one">
          {i ? <span className="ol-or">or</span> : null}
          <span className={n === NEW ? 'ol-end ol-end--new' : 'ol-end'}>{n}</span>
        </span>
      ))}
    </span>
  ) : (
    <span className="ol-or">nowhere yet</span>
  )

/** What sets a move off, as a sentence: what starts it, and what calls it. */
const setOffSentence = (code: MoveInCode | undefined, nameOf: (id: string) => string): string => {
  if (!code?.at) return 'Not built: no move tag in the code says it yet.'
  const starts = [...code.triggers, ...code.pages].map(nameOf)
  const calls = code.features.map(nameOf)
  if (!calls.length) return 'Built, but no feature calls it yet.'
  return `${starts.length ? `Started by ${starts.join(', ')}; called` : 'Called'} by ${calls.join(', ')}.`
}

export const LifecycleSection = ({ lifecycle, kept, locked, onChange, entity, nameOf = (id) => id.split(':').pop() ?? id, pick = null, lit, onPick = () => {} }: Props) => {
  const [status, setStatus] = useState('')
  const [dropping, setDropping] = useState(false)
  const [editing, setEditing] = useState<{ was: string | null; name: string; from: string[]; to: string[] } | null>(null)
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

  // One move written at a time: its name, and the statuses it goes from and to, each a button to switch on.
  const save = (): void => {
    if (!editing) return
    const name = editing.name.trim()
    const taken = lifecycle.moves.some((m) => m.name === name && m.name !== editing.was)
    if (!name || taken) return
    const move = { name, from: editing.from, to: editing.to }
    set({ moves: editing.was === null ? [...lifecycle.moves, move] : lifecycle.moves.map((m) => (m.name === editing.was ? move : m)) })
    setEditing(null)
  }
  const flip = (side: 'from' | 'to', status: string): void =>
    setEditing((e) => (e ? { ...e, [side]: e[side].includes(status) ? e[side].filter((x) => x !== status) : [...e[side], status] } : e))
  const nameTaken = Boolean(editing && lifecycle.moves.some((m) => m.name === editing.name.trim() && m.name !== editing.was))
  const editor = editing ? (
    <form
      className="ol-editor"
      aria-label={editing.was === null ? 'New move' : `Change ${editing.was}`}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <label className="ol-editor-row">
        <span className="od-label">Name</span>
        <input
          className="ds-input od-mono"
          aria-label="Move name"
          autoFocus
          value={editing.name}
          placeholder="the function that makes it, like saveTags"
          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
        />
      </label>
      {(['from', 'to'] as const).map((side) => (
        <div key={side} className="ol-editor-row" role="group" aria-label={side === 'from' ? 'Goes from' : 'Goes to'}>
          <span className="od-label">{side === 'from' ? 'From' : 'To'}</span>
          <div className="ol-statuses">
            {(side === 'from' ? [NEW, ...names] : names).map((st) => (
              <button
                key={st}
                type="button"
                className={`ol-status${st === NEW ? ' ol-status--new' : ''} ol-choice`}
                aria-pressed={editing[side].includes(st)}
                onClick={() => flip(side, st)}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      ))}
      {nameTaken ? <p className="od-finding od-finding--problem">There is already a move called {editing.name.trim()}.</p> : null}
      <div className="ol-editor-foot">
        <button type="submit" className="ds-button ds-button--loud" disabled={!editing.name.trim() || nameTaken}>
          Done
        </button>
        <button type="button" className="ds-button" onClick={() => setEditing(null)}>
          Cancel
        </button>
        {editing.was !== null ? (
          <button
            type="button"
            className="ds-button ds-button--bare ol-remove"
            onClick={() => {
              set({ moves: lifecycle.moves.filter((m) => m.name !== editing.was) })
              setEditing(null)
            }}
          >
            <X size={13} aria-hidden="true" /> Remove this move
          </button>
        ) : null}
      </div>
    </form>
  ) : null

  return (
    <section className="od-section ol" aria-label="Lifecycle">
      <div className="ol-head">
        <span className="ds-label">Lifecycle</span>
        {locked ? null : dropping ? (
          <span className="od-delete-ask" role="alertdialog" aria-label="Take its lifecycle away?">
            <span>Take its lifecycle away, and make it a plain term?</span>
            <button type="button" className="ds-button ds-button--danger" onClick={() => onChange(null)}>
              Take it away
            </button>
            <button type="button" className="ds-button" onClick={() => setDropping(false)}>
              Keep it
            </button>
          </span>
        ) : (
          <button type="button" className="ds-button ds-button--bare ol-drop" onClick={() => setDropping(true)}>
            Make it a plain term
          </button>
        )}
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
        {locked || editing !== null ? null : (
          <button type="button" className="ds-button ds-button--bare ol-add-move" onClick={() => setEditing({ was: null, name: '', from: [], to: [] })}>
            <Plus size={14} aria-hidden="true" /> Add a move
          </button>
        )}
      </div>
      <ul className="ol-moves" aria-label="Moves">
        {editing && editing.was === null ? <li className="ol-move ol-move--editing">{editor}</li> : null}
        {lifecycle.moves.map((m) => {
          if (editing?.was === m.name) return <li key={m.name} className="ol-move ol-move--editing">{editor}</li>
          const code = codeOf(m.name)
          const picked = pickedMove?.name === m.name
          return (
            <li key={m.name} className={`ol-move${picked ? ' ol-move--picked' : ''}${dim(`move:${m.name}`)}`}>
              <button type="button" className="ol-move-pick" aria-pressed={picked} aria-label={`Pick ${m.name}`} onClick={() => choose({ kind: 'move', name: m.name })}>
                <span className="ol-move-name">{m.name}</span>
                <span className="ol-route" aria-label={`from ${m.from.join(' or ') || 'nowhere'} to ${m.to.join(' or ') || 'nowhere'}`}>
                  <Statuses names={m.from} />
                  <span className="ol-arrow" aria-hidden="true">→</span>
                  <Statuses names={m.to} />
                </span>
                {entity ? <span className={code?.at ? 'ol-setoff' : 'ol-setoff ol-setoff--unbuilt'}>{setOffSentence(code, nameOf)}</span> : null}
              </button>
              {locked ? null : (
                <button type="button" className="ds-button ds-button--bare ol-edit" aria-label={`Change ${m.name}`} onClick={() => setEditing({ was: m.name, name: m.name, from: m.from, to: m.to })}>
                  <Pencil size={13} aria-hidden="true" />
                </button>
              )}
            </li>
          )
        })}
        {!lifecycle.moves.length && editing === null ? <li className="ol-move ol-move--none od-quiet">No moves yet. Add the ways a record goes from one status to another.</li> : null}
      </ul>
    </section>
  )
}
