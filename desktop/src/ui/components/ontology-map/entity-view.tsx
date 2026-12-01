// codegraph: page canvas
// An entity opened on the ontology graph (ADR 0043). The rest of the graph is
// gone; the entity blooms out where it sits into its statuses and the moves
// between them, each move saying what sets it off. On the left, a small map of
// the architecture shows the cards it lives across; on the right, its entry.
// Picking a status, a move or a card lights what it runs through in all three.
import { ArrowLeft, Maximize2, PenLine, X } from 'lucide-react'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { CardsMap } from './cards-map.js'
import { LifecycleDiagram } from './lifecycle-diagram.js'
import { TermEntry } from './dictionary.js'
import { lightsOf, movesOf, type EntityShown, type Laid, type Pick } from './entity.js'
import { changeOf, termFileOf, type Edits, type Model, type ViewTerm } from './model.js'

/** The room left between the two cards, in the canvas's own pixels. */
export type Room = { left: number; right: number }


export const EntityView = ({
  term,
  ontology,
  edits,
  shown,
  laid,
  hub,
  layer,
  pick,
  onPick,
  onRoom,
  onClose,
  onOpen,
  onSketchStore,
  bloom,
  onBloom,
  onUnbloom,
}: {
  term: ViewTerm
  ontology: Model
  edits: Edits
  /** The entity as its code has it; null while it is read. */
  shown: EntityShown | null
  laid: Laid
  /** Where the entity sits on the graph. */
  hub: { x: number; y: number }
  /** The layer the graph moves with its view, each frame. */
  layer: RefObject<SVGGElement>
  pick: Pick
  onPick: (pick: Pick) => void
  onRoom: (room: Room) => void
  onClose: () => void
  onOpen: (key: string) => void
  /** Opens a sketch with the entity's store on it, to draw a change to the
   *  store and hand it to the agent as a proposal (ADR 0020). */
  onSketchStore?: (store: { id: string; path: string; container: string }) => void
  /** The lifecycle is open on the graph; otherwise only the two cards show,
   *  over the graph as it is. */
  bloom: boolean
  onBloom: () => void
  /** Back from the lifecycle to the graph, the two cards still open. */
  onUnbloom: () => void
}) => {
  const lifecycle = term.lifecycle!
  const entity = shown?.entity ?? null
  const lit = lightsOf(pick, lifecycle, entity)
  const picking = pick !== null
  const left = useRef<HTMLElement>(null)
  const right = useRef<HTMLElement>(null)

  // Tell the graph how much room the two cards leave, so it can fit the bloom in it.
  useLayoutEffect(() => {
    const canvas = left.current?.parentElement?.getBoundingClientRect()
    const a = left.current?.getBoundingClientRect()
    const b = right.current?.getBoundingClientRect()
    if (canvas && a && b) onRoom({ left: a.right - canvas.left, right: b.left - canvas.left })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown === null, bloom])

  const nameOf = (id: string): string => shown?.components.find((c) => c.id === id)?.name ?? shown?.stores.find((s) => s.id === id)?.path ?? id.split(':').pop() ?? id
  const shift = { x: hub.x - laid.hub.x, y: hub.y - laid.hub.y }
  const choose = (next: Pick): void => onPick(pick && next && pick.kind === next.kind && pick.name === next.name ? null : next)
  const ran = movesOf(pick, lifecycle, entity)

  return (
    <>
      {bloom ? (
      <svg className="oe-layer" aria-label={`${term.name}'s lifecycle`} role="group">
        <g ref={layer}>
          <g transform={`translate(${shift.x} ${shift.y})`}>
            <LifecycleDiagram laid={laid} lifecycle={lifecycle} lit={lit} pick={pick} onPick={onPick} id="oe-graph" />
          </g>
        </g>
      </svg>
      ) : null}

      {bloom ? (
        <div className="oe-back">
          <button type="button" className="ds-button" onClick={onUnbloom}>
            <ArrowLeft size={14} aria-hidden="true" /> All terms
          </button>
          <span className="oe-back-name">
            <span className="og-glyph og-glyph--entities" aria-hidden="true" /> {term.name}
          </span>
        </div>
      ) : null}

      <aside ref={left} className={bloom ? 'oe-cards ds-card' : 'oe-cards oe-cards--beside ds-card'} aria-label="Across the architecture">
        <div className="oe-cards-top">
          <span className="oe-back-name">
            <span className="og-glyph og-glyph--entities" aria-hidden="true" /> {term.name}
          </span>
          {bloom ? null : (
            <button type="button" className="ds-button" onClick={onBloom}>
              <Maximize2 size={14} aria-hidden="true" /> Open its lifecycle
            </button>
          )}
          <button type="button" className="ds-button ds-button--bare" aria-label={`Close ${term.name}`} onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <header className="oe-cards-head">
          <span className="ds-label">Across the architecture</span>
          <span className="od-quiet">{ontology.repos.find((r) => r.address === term.repo)?.name}</span>
        </header>
        {!shown ? (
          <p className="od-quiet">Reading the code…</p>
        ) : !entity ? (
          <p className="od-quiet">Its repo is not on this computer, so its code cannot be read.</p>
        ) : !entity.keeper ? (
          <p className="od-quiet">No store called {term.store || 'anything'} is kept in the code yet, so nothing moves a {term.name.toLowerCase()}.</p>
        ) : (
          <CardsMap shown={shown} term={term.name} lit={lit} picking={picking} onPick={choose} />
        )}
        {entity?.store && onSketchStore ? (
          <button
            type="button"
            className="ds-button oe-sketch"
            onClick={() => {
              const store = shown?.stores.find((s) => s.id === entity.store)
              if (store) onSketchStore(store)
            }}
          >
            <PenLine size={14} aria-hidden="true" /> Change the store on a sketch
          </button>
        ) : null}
        {entity?.keeper ? (
          <p className="oe-cards-foot">
            {!pick
              ? `Moved by ${new Set(entity.moves.flatMap((m) => m.features)).size} features through ${nameOf(entity.keeper)}; ${entity.readers.length} more only ${entity.readers.length === 1 ? 'reads' : 'read'} it.${entity.compared.length ? ` Its status is compared in ${entity.compared.length} ${entity.compared.length === 1 ? 'place' : 'places'} outside it (≠): each only shows it, or decides what ${nameOf(entity.keeper)} should.` : ''} Pick a status, a move or a card.`
              : ran.length
                ? `${pick.kind === 'card' ? nameOf(pick.name) : pick.name} runs ${ran.join(', ')}.`
                : `${pick.kind === 'card' ? nameOf(pick.name) : pick.name} runs no move.`}
          </p>
        ) : null}
      </aside>

      <aside ref={right} className="oe-entry">
        <TermEntry
          term={term}
          ontology={ontology}
          edits={edits}
          change={changeOf(ontology, term.repo, termFileOf(term))}
          onOpen={onOpen}
          onGraph={() => onClose()}
          entity={entity}
          nameOf={nameOf}
          pick={pick}
          lit={picking ? lit : undefined}
          onPick={onPick}
        />
      </aside>

      <div className="oe-key" aria-hidden="true" hidden={!bloom}>
        <span>
          <span className="oe-key-status" /> status
        </span>
        <span>
          <span className="oe-key-move" /> move
        </span>
        <span className="oe-key-by">trigger › feature: what sets it off</span>
        <span>
          <span className="oe-key-move oe-key-move--unbuilt" /> not built
        </span>
      </div>
    </>
  )
}

