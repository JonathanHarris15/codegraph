// codegraph: test module schemas
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { lookingNow, sayInSketch, sayLooking, sayWhere, useFolder as useAgents, agentsInSketches, whereIs } from '../src/modules/agents/index.js'
import { readAnnotations, useFolder as useAnnotations, writeAnnotations, type Layer } from '../src/modules/annotations/index.js'
import { readCardTypes, useFolder as useCardTypes, writeCardTypes, type CardType } from '../src/modules/card-types/index.js'
import { editsOf, instructionsFor, keepEdit, useFolder as useInstructions } from '../src/modules/instructions/index.js'
import {
  addPerson,
  addProject,
  addShallowSystem,
  addSoftwareSystem,
  chooseBranch,
  findProject,
  keepProject,
  putOnline,
  useFolder as useProjects,
  type Project,
} from '../src/modules/projects/index.js'
import { blankCard, newSketch, readSketch, useFolder as useSketches, writeSketch, type Sketch } from '../src/modules/sketches/index.js'
import { closeYard, openYard, type Yard } from './yard.js'

/** Every store a module keeps on disk holds its records to the JSON Schema
 *  beside it (ADR 0023): a real record goes in, and one missing a field every
 *  record has is refused, by name, and never written. */
let yard: Yard

beforeAll(() => {
  yard = openYard('store-schemas')
  for (const use of [useAgents, useAnnotations, useCardTypes, useInstructions, useProjects, useSketches]) use(yard.home)
})
afterAll(() => closeYard(yard))

/** Refused, with the store named, and the paths of what is wrong. */
const refused = (write: () => void, store: string, field: string): void => {
  expect(write).toThrowError(new RegExp(`^${store}: [\\s\\S]*${field}`))
}

describe('instructions', () => {
  it('keeps a person\'s own words for a topic', () => {
    keepEdit('setup', 'Set it up my way.')
    expect(instructionsFor('setup')).toBe('Set it up my way.')
  })

  it('refuses an edit with no words', () => {
    refused(() => keepEdit('tags', undefined as unknown as string), 'instructions', 'topics.tags.0.text')
    expect(editsOf('tags')).toEqual([])
  })
})

describe('projects', () => {
  let project: Project

  it('keeps a project with a repo, a shallow system, a person and members', () => {
    project = addProject('Mosaic Church')
    addSoftwareSystem(project.id, { name: 'mosaic', path: join(yard.path, 'mosaic'), remote: 'someone/mosaic' })
    const system = findProject(project.id)!.systems[0]!
    chooseBranch(project.id, system.id, 'main')
    addShallowSystem(project.id, 'Stripe')
    addPerson(project.id, 'Elder')
    putOnline(project.id, { id: '1', login: 'someone', name: 'Someone', avatar: 'https://example.com/a.png' })
    expect(findProject(project.id)).toMatchObject({ online: true, ownerId: '1', people: [{ name: 'Elder' }], shallow: [{ name: 'Stripe' }] })
  })

  it('refuses a project with no short name', () => {
    const { shortName: _gone, ...broken } = findProject(project.id)!
    refused(() => keepProject(broken as Project), 'projects', 'projects.0.shortName')
    expect(findProject(project.id)!.shortName).toBe('mosaic-church')
  })
})

describe('sketches', () => {
  const root = (): Sketch['root'] => {
    const top = blankCard('root', 'Mosaic', 'project')
    const app = { ...blankCard('app', 'App', 'system', 'software system'), x: 40, y: 60 }
    const db = { ...blankCard('db', 'people', 'system', 'store'), fields: [{ name: 'id', holds: 'text', needed: true, pointsAt: '' }], others: '' }
    return { ...top, children: [app, db], wires: [{ id: 'w1', from: 'app', to: 'db', kind: 'keeps', words: 'keeps people', sides: { from: 'e' } }] }
  }

  it('keeps a sketch with cards, a wire and a layer of notes', () => {
    const sketch: Sketch = {
      ...newSketch('p1', 'Next', root()),
      layers: [{ id: 'l1', name: 'Notes', shown: true, snaps: true, items: [{ id: 'n1', at: 'root', kind: 'sticky', x: 0, y: 0, w: 180, h: 110, text: 'Hi', color: 'yellow' }] }],
    }
    writeSketch(sketch)
    expect(readSketch('p1', sketch.id)).toEqual(sketch)
  })

  it('refuses a card with no name, however deep it is', () => {
    const sketch = newSketch('p1', 'Broken', root())
    const { name: _gone, ...nameless } = sketch.root.children[0]!
    const broken = { ...sketch, root: { ...sketch.root, children: [nameless as Sketch['root']] } }
    refused(() => writeSketch(broken), 'sketches', 'root.children.0.name')
    expect(readSketch('p1', sketch.id)).toBeNull()
  })
})

describe('card-types', () => {
  const queue: CardType = { id: 't1', name: 'queue', icon: 'inbox', shape: 'pill', color: 'blue' }

  it('keeps a person\'s own card types', () => {
    writeCardTypes([queue])
    expect(readCardTypes()).toEqual([queue])
  })

  it('refuses a type with no shape', () => {
    const { shape: _gone, ...shapeless } = queue
    refused(() => writeCardTypes([shapeless as CardType]), 'card-types', 'types.0.shape')
    expect(readCardTypes()).toEqual([queue])
  })
})

describe('annotations', () => {
  const layers: Layer[] = [
    {
      id: 'l1',
      name: 'Review',
      shown: true,
      snaps: true,
      items: [
        { id: 's1', at: 'top', kind: 'sticky', x: 0, y: 0, w: 160, h: 110, text: 'Split the db?', color: 'yellow', near: { card: 'db', dx: 4, dy: -12 }, pointers: [{ dx: 10, dy: 10 }] },
        { id: 'a1', at: 'top', kind: 'arrow', x: 0, y: 0, w: 160, h: 0, text: '', color: '', from: { annotation: 's1' }, to: { card: 'db', seam: 'n' } },
      ],
    },
  ]

  it('keeps the layers over a map, with the marks of the branch they are on', () => {
    writeAnnotations('p1', layers, 'system:main', { from: 'abc', head: 'def' })
    expect(readAnnotations('p1', 'system:main')).toEqual(layers)
  })

  it('refuses an annotation with no kind', () => {
    const { kind: _gone, ...kindless } = layers[0]!.items[0]!
    refused(() => writeAnnotations('p1', [{ ...layers[0]!, items: [kindless as Layer['items'][number]] }]), 'annotations', 'layers.0.items.0.kind')
    expect(readAnnotations('p1', 'system:main')).toEqual(layers)
  })
})

describe('whereabouts', () => {
  let repo = ''
  beforeAll(() => {
    repo = join(yard.path, 'repo')
    mkdirSync(repo)
  })

  it('keeps where an agent says it is working', () => {
    sayWhere(repo, 'web/api', 'adding the search')
    expect(whereIs(repo)).toMatchObject({ card: 'web/api', words: 'adding the search' })
  })

  it('refuses whereabouts with no words', () => {
    refused(() => sayWhere(repo, 'web/db', undefined as unknown as string), 'whereabouts', 'words')
    expect(whereIs(repo)?.card).toBe('web/api')
  })
})

describe('presence', () => {
  it('keeps an agent\'s cursor on a sketch, and what the person has open', () => {
    sayInSketch('s1', { library: 'p1', sketchName: 'Next', who: 'Claude', inside: 'root', target: 'app', x: 10, y: 20, words: 'drawing the app' })
    sayLooking({ library: 'p1', sketchId: 's1', sketchName: 'Next', trail: ['Mosaic'], inside: 'root', over: 'app', picked: ['db'], seen: [{ id: 'app', what: 'card', name: 'App', x: 0, y: 0, w: 200, h: 120 }] })
    expect(agentsInSketches('p1')).toMatchObject([{ who: 'Claude', sketchId: 's1' }])
    expect(lookingNow()).toMatchObject({ sketchId: 's1', picked: ['db'] })
  })

  it('refuses what the person has open with no sketch name', () => {
    refused(() => sayLooking({ library: 'p1', sketchId: 's2', trail: [], inside: 'root', over: '', picked: [], seen: [] } as unknown as Parameters<typeof sayLooking>[0]), 'presence', 'sketchName')
    expect(lookingNow()?.sketchId).toBe('s1')
  })
})
