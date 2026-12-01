// codegraph: feature show-annotations uses annotations, places, projects, reader, sync
import type { Layer } from '../modules/annotations/index.js' // codegraph: wire takes the shape of a layer
import { readLayers } from '../modules/places/index.js' // codegraph: wire reads the layers for each map
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import type { Point } from '../modules/reader/index.js' // codegraph: wire names where each map was read
import { settleMaps } from '../modules/sync/index.js' // codegraph: wire settles each map first

/** The annotation layers drawn over a project's maps, as those maps stand. */
export const showAnnotations = async (projectId: string, points: Record<string, Point> = {}): Promise<Layer[]> => {
  const project = findProject(projectId)
  if (!project) return []
  return readLayers(projectId, await settleMaps(project, points))
}
