// codegraph: feature save-arrangement uses arrangements, places, projects, reader, sync, together, members
import type { Arrangement } from '../modules/arrangements/index.js' // codegraph: wire takes the shape of an arrangement
import { iMay } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { mapsNow, onLocalMap, readSpots, writeSpots } from '../modules/places/index.js' // codegraph: wire keeps where cards sit on each map
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import type { Point } from '../modules/reader/index.js' // codegraph: wire names where each map was read
import { sendMap } from '../modules/sync/index.js' // codegraph: wire sends the arrangement online
import { mergeItems } from '../modules/together/index.js' // codegraph: wire keeps what others moved meanwhile

/** Keeps where a person has put the cards and the wires' sentences of a project's
 *  maps, as those maps stand. What is not in it the map lays out itself. `seen` is
 *  what last reached the window, so saving keeps what others have moved since. A
 *  viewer may only move things on their own local maps. */
export const saveArrangement = async (projectId: string, arrangement: Arrangement, points: Record<string, Point> = {}, seen?: Arrangement): Promise<Arrangement> => {
  const project = findProject(projectId)
  if (!project) return arrangement
  const maps = await mapsNow(project.systems, points)
  const allowed = iMay(project, 'draw')
  const now = readSpots(projectId, maps)
  const merged = seen ? mergeItems(seen, arrangement, now) : arrangement
  const kept = allowed ? merged : [...now.filter((spot) => !onLocalMap(spot.id, maps)), ...merged.filter((spot) => onLocalMap(spot.id, maps))]
  await sendMap(projectId, writeSpots(projectId, maps, kept))
  return readSpots(projectId, maps)
}
