// codegraph: feature save-annotations uses annotations, places, projects, reader, sync, together, members
import { type Layer } from '../modules/annotations/index.js' // codegraph: wire takes the shape of a layer
import { iMay } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { mapsNow, onLocalMap, readLayers, writeLayers } from '../modules/places/index.js' // codegraph: wire keeps the layers with their maps
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import type { Point } from '../modules/reader/index.js' // codegraph: wire names where each map was read
import { sendMap } from '../modules/sync/index.js' // codegraph: wire sends the layers online
import { mergeItems } from '../modules/together/index.js' // codegraph: wire keeps what others added meanwhile

/** Keeps the annotation layers drawn over a project's maps, as those maps stand.
 *  `seen` is what last reached the window, so saving keeps what others have added
 *  since. A viewer may only keep notes on their own local maps. */
export const saveAnnotations = async (projectId: string, layers: Layer[], points: Record<string, Point> = {}, seen?: Layer[]): Promise<Layer[]> => {
  const project = findProject(projectId)
  if (!project) return layers
  const maps = await mapsNow(project.systems, points)
  const allowed = iMay(project, 'draw')
  const now = readLayers(projectId, maps)
  const merged = seen ? mergeItems(seen, layers, now) : layers
  const kept = allowed
    ? merged
    : now.map((layer) => ({
        ...layer,
        items: [
          ...layer.items.filter((item) => !onLocalMap(item.at, maps)),
          ...(merged.find((l) => l.id === layer.id)?.items.filter((item) => onLocalMap(item.at, maps)) ?? []),
        ],
      }))
  await sendMap(projectId, writeLayers(projectId, maps, kept))
  return readLayers(projectId, maps)
}
