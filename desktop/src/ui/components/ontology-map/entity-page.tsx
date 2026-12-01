// codegraph: page canvas
// An entity in the dictionary (ADR 0043): its entry on the right, to write
// in, and on the left its lifecycle drawn above a small map of the
// architecture it lives across. Picking a status, a move or a card lights
// what it runs through in all three.
import { useEffect, useMemo, useState } from 'react'
import { CardsMap, cardsMapSize } from './cards-map.js'
import { TermEntry } from './dictionary.js'
import { layOut, lightsOf, movesOf, setOffWords, type EntityShown, type Pick } from './entity.js'
import { LifecycleDiagram } from './lifecycle-diagram.js'
import { MiniCanvas } from './mini-canvas.js'
import { changeOf, termFileOf, type Edits, type Model, type ViewTerm } from './model.js'

/** Room round the drawing, so nothing sits on the pane's edge. */
const MARGIN = 40

export const EntityPage = ({
  term,
  ontology,
  edits,
  onOpen,
  onGraph,
  onEntity,
}: {
  term: ViewTerm
  ontology: Model
  edits: Edits
  onOpen: (key: string) => void
  onGraph: (key: string) => void
  onEntity: (repo: string, term: string) => Promise<EntityShown>
}) => {
  const lifecycle = term.lifecycle!
  const [shown, setShown] = useState<EntityShown | null>(null)
  const [pick, setPick] = useState<Pick>(null)

  useEffect(() => {
    let here = true
    setShown(null)
    void onEntity(term.repo, term.name).then((read) => here && setShown(read))
    return () => {
      here = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term.repo, term.name])

  const entity = shown?.entity ?? null
  const lit = lightsOf(pick, lifecycle, entity)
  const nameOf = (id: string): string => shown?.components.find((c) => c.id === id)?.name ?? shown?.stores.find((s) => s.id === id)?.path ?? id.split(':').pop() ?? id
  const laid = useMemo(
    () =>
      layOut(
        lifecycle,
        (name) => (entity ? setOffWords(entity.moves.find((m) => m.name === name) ?? { name, from: [], to: [], at: null, features: [], triggers: [], pages: [] }, nameOf) : []),
        (name) => Boolean(!entity || entity.moves.find((m) => m.name === name)?.at),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lifecycle, shown],
  )
  const { x, y, w, h } = laid.bounds
  const ran = movesOf(pick, lifecycle, entity)

  return (
    <div className="od-entity">
      <div className="od-entity-left">
        <section className="ds-card od-entity-pane" aria-label="Lifecycle">
          <header className="oe-cards-head">
            <span className="ds-label">Lifecycle</span>
            <span className="od-quiet">status held in {lifecycle.field || '—'}</span>
          </header>
          {lifecycle.statuses.length ? (
            <MiniCanvas bounds={{ x: x - MARGIN, y: y - MARGIN, w: w + 2 * MARGIN, h: h + 2 * MARGIN }} label={`${term.name}'s lifecycle`}>
              <LifecycleDiagram laid={laid} lifecycle={lifecycle} lit={lit} pick={pick} onPick={setPick} id="od-entity" entity={{ name: term.name }} />
            </MiniCanvas>
          ) : (
            <p className="od-quiet">No statuses yet. Add them in the entry, and the lifecycle draws itself here.</p>
          )}
        </section>
        <section className="ds-card od-entity-pane" aria-label="Across the architecture">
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
            <MiniCanvas bounds={{ x: -8, y: -8, w: cardsMapSize(shown).w + 16, h: cardsMapSize(shown).h + 16 }} label={`Where a ${term.name.toLowerCase()} lives in the architecture`}>
              <CardsMap inside shown={shown} term={term.name} lit={lit} picking={pick !== null} onPick={(next) => setPick(pick && next && pick.kind === next.kind && pick.name === next.name ? null : next)} />
            </MiniCanvas>
          )}
          {entity?.keeper && pick ? (
            <p className="oe-cards-foot">
              {pick.kind === 'card' ? nameOf(pick.name) : pick.name} runs {ran.length ? ran.join(', ') : 'no move'}.
            </p>
          ) : null}
        </section>
      </div>
      <div className="od-entity-entry">
        <TermEntry
          term={term}
          ontology={ontology}
          edits={edits}
          change={changeOf(ontology, term.repo, termFileOf(term))}
          onOpen={onOpen}
          onGraph={onGraph}
          entity={entity}
          nameOf={nameOf}
          pick={pick}
          lit={pick ? lit : undefined}
          onPick={setPick}
        />
      </div>
    </div>
  )
}
