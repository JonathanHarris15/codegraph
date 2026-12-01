// codegraph: module trail
// codegraph: front door Trail
import type { Level } from '../../modules/cards/index.js' // codegraph: wire knows each step's level
import { isStore } from './kind-glyph.js' // codegraph: wire tells which cards are stores

const LEVEL_WORD: Record<Level, string> = {
  project: 'project',
  system: 'software system',
  container: 'container',
  component: 'component',
  code: 'code',
}

/** Where you are. Each step goes back to it; the last one is where you are.
 *  The level word under each name teaches the five levels, which a person
 *  needs taught once, and answers why a project and its software system can
 *  carry the same name. A store says it is one: it is not a component. A
 *  page open over the map, like the design system, is a last step of its
 *  own, so going back up the trail leaves it.
 */
export const Trail = ({
  steps,
  onGo,
  then = '',
}: {
  steps: { id: string; name: string; level: Level; kind?: string }[]
  onGo: (i: number) => void
  /** A page open over the last step, named as one more step. */
  then?: string
}) => (
  <nav className="map-trail" aria-label="Where you are">
    {steps.map((step, i) => {
      const here = !then && i === steps.length - 1
      return (
        <span key={step.id} className="map-trail-step">
          {i > 0 ? (
            <span className="map-trail-gap" aria-hidden="true">
              ›
            </span>
          ) : null}
          <button
            type="button"
            className={here ? 'map-trail-here' : 'map-trail-link'}
            aria-current={here ? 'page' : undefined}
            onClick={() => onGo(i)}
          >
            <span>{step.name || 'Unnamed'}</span>
            <span className="map-trail-level">{step.kind && isStore(step.kind) ? step.kind : LEVEL_WORD[step.level]}</span>
          </button>
        </span>
      )
    })}
    {then ? (
      <span className="map-trail-step">
        <span className="map-trail-gap" aria-hidden="true">
          ›
        </span>
        <span className="map-trail-here map-trail-then" aria-current="page">
          <span>{then}</span>
          <span className="map-trail-level">view</span>
        </span>
      </span>
    ) : null}
  </nav>
)
