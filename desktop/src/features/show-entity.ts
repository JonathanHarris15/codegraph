// codegraph: feature show-entity uses projects, reader, machine
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the repo's folder
import { live, readMap, type Component, type Container, type Entity, type Store, type Wire } from '../modules/reader/index.js' // codegraph: wire reads the entity and the map it lives across
import { isThere } from '../modules/machine/index.js' // codegraph: wire tells whether a working copy is here

/** An entity opened on the ontology map (ADR 0043): the term's lifecycle as
 *  the code has it, and its repo's map plainly, for the small map of the
 *  cards it lives across. */
export type EntityShown = {
  entity: Entity | null
  containers: Pick<Container, 'id' | 'name' | 'kind'>[]
  components: Pick<Component, 'id' | 'name' | 'kind' | 'container'>[]
  stores: Pick<Store, 'id' | 'path' | 'container'>[]
  wires: Pick<Wire, 'from' | 'to' | 'kind'>[]
}

const nothing: EntityShown = { entity: null, containers: [], components: [], stores: [], wires: [] }

/** One term of one of a project's repos, as an entity, read from its working
 *  copy on this computer. A term with no lifecycle is no entity. */
export const showEntity = async (projectId: string, systemId: string, term: string): Promise<EntityShown> => {
  const system = findProject(projectId)?.systems.find((s) => s.id === systemId)
  if (!system?.path || !isThere(system.path)) return nothing
  const map = await readMap(system.path, live)
  return {
    entity: map.entities.find((e) => e.term === term) ?? null,
    containers: map.containers.map(({ id, name, kind }) => ({ id, name, kind })),
    components: map.components.map(({ id, name, kind, container }) => ({ id, name, kind, container })),
    stores: map.stores.map(({ id, path, container }) => ({ id, path, container })),
    wires: map.wires.map(({ from, to, kind }) => ({ from, to, kind })),
  }
}
