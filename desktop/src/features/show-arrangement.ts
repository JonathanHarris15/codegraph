// codegraph: feature show-arrangement uses arrangements, places, projects, reader, sync
import type { Arrangement } from '../modules/arrangements/index.js' // codegraph: wire takes the shape of an arrangement
import { readSpots } from '../modules/places/index.js' // codegraph: wire reads where cards sit on each map
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import type { Point } from '../modules/reader/index.js' // codegraph: wire names where each map was read
import { settleMaps } from '../modules/sync/index.js' // codegraph: wire settles each map first

/** Where people have moved the cards and sentences of a project's maps, as those
 *  maps stand. A map whose branch has been merged into it takes that up first. */
export const showArrangement = async (projectId: string, points: Record<string, Point> = {}): Promise<Arrangement> => {
  const project = findProject(projectId)
  if (!project) return []
  return readSpots(projectId, await settleMaps(project, points))
}
