// codegraph: feature delete-sketch uses sketches, sync, members, projects
import { iMay, whoIsIn } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import { LOOSE, readSketch, removeSketch, SHARED_WITH_ME } from '../modules/sketches/index.js' // codegraph: wire removes the sketch
import { sendUp, sketchPath } from '../modules/sync/index.js' // codegraph: wire sends the removal online

/** Takes a sketch and its mockups out of its library, for everyone who has it. */
export const deleteSketch = async (projectId: string, sketchId: string): Promise<void> => {
  const sketch = readSketch(projectId, sketchId)
  const me = whoIsIn()?.id ?? ''
  // Someone else's shared sketch is theirs to delete, and a viewer deletes nothing.
  if (projectId === SHARED_WITH_ME) return
  if (projectId === LOOSE && sketch?.ownerId && sketch.ownerId !== me) return
  const project = findProject(projectId)
  if (project && !iMay(project, 'draw')) return
  removeSketch(projectId, sketchId)
  const path = sketch ? sketchPath(sketch) : ''
  if (path) await sendUp(path)
}
