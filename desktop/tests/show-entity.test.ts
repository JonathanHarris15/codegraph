// codegraph: test feature show-entity
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../src/features/create-project.js'
import { linkSoftwareSystem } from '../src/features/link-software-system.js'
import { showEntity } from '../src/features/show-entity.js'
import { useChooser } from '../src/modules/machine/index.js'
import { findProject, useFolder } from '../src/modules/projects/index.js'
import { aWardrobeRepo, closeYard, openYard, type Yard } from './yard.js'

/** An entity opened on the ontology map (ADR 0043): its statuses and moves,
 *  and the part of its repo's map it lives across, for the small map beside it. */
let yard: Yard
let projectId = ''
let systemId = ''

beforeEach(async () => {
  yard = openYard('show-entity')
  useFolder(yard.home)
  useChooser(async () => '')
  const repo = aWardrobeRepo(yard)
  projectId = (await createProject('Wardrobe')).id
  await linkSoftwareSystem(projectId, repo)
  systemId = findProject(projectId)!.systems[0]!.id
})

afterEach(() => closeYard(yard))

describe('showing an entity', () => {
  it('gives the entity, with each move and what sets it off', async () => {
    const shown = await showEntity(projectId, systemId, 'Garment')
    expect(shown.entity).toMatchObject({ term: 'Garment', store: 'store:db:garments', keeper: 'api:module:garments-manager', field: 'status' })
    expect(shown.entity!.moves.find((m) => m.name === 'saveTags')).toMatchObject({
      features: ['api:feature:tagging'],
      triggers: ['api:trigger:cutout-kept'],
      at: { file: 'functions/garments.ts', line: 10 },
    })
    expect(shown.entity!.readers).toEqual(['api:feature:list-closet'])
  })

  it("gives the repo's map plainly, for the small map: its containers, cards, stores and wires", async () => {
    const shown = await showEntity(projectId, systemId, 'Garment')
    expect(shown.containers.map((c) => c.name)).toEqual(['api', 'db'])
    expect(shown.components).toContainEqual({ id: 'api:trigger:cutout-kept', name: 'cutout-kept', kind: 'trigger', container: 'api' })
    expect(shown.stores).toEqual([{ id: 'store:db:garments', path: 'garments', container: 'db' }])
    expect(shown.wires).toContainEqual({ from: 'api:trigger:cutout-kept', to: 'api:feature:tagging', kind: 'starts' })
    expect(shown.wires).toContainEqual({ from: 'api:module:garments-manager', to: 'store:db:garments', kind: 'keeps' })
  })

  it('gives no entity for a term with no lifecycle, or a repo that is not on this computer', async () => {
    expect((await showEntity(projectId, systemId, 'Closet')).entity).toBeNull()
    expect(await showEntity(projectId, 'nowhere', 'Garment')).toEqual({ entity: null, containers: [], components: [], stores: [], wires: [] })
  })
})
