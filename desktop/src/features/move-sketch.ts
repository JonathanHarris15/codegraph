// codegraph: feature move-sketch uses sketches, projects, members, sync
import { iMay, type Changed } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import { copySketchFiles, LOOSE, readSketch, removeSketch, writeSketch } from '../modules/sketches/index.js' // codegraph: wire moves the sketch and its files
import { sendSketch, sendUp, sketchPath } from '../modules/sync/index.js' // codegraph: wire sends the move online

/** Moves a loose sketch into a project's library, for all its members. Anyone it
 *  was shared with who is not on the project loses it. It only goes this way. */
export const moveSketch = async (sketchId: string, projectId: string): Promise<Changed> => {
  const sketch = readSketch(LOOSE, sketchId)
  const project = findProject(projectId)
  if (!sketch) return { ok: false, problem: 'That sketch is not in your own library.' }
  if (!project) return { ok: false, problem: 'That project is not on this computer.' }
  if (!iMay(project, 'draw')) return { ok: false, problem: 'A viewer cannot add a sketch to this project.' }
  const wasOnline = sketchPath(sketch)
  copySketchFiles({ projectId: LOOSE, sketchId }, { projectId, sketchId })
  const { ownerId: _o, members: _m, memberIds: _i, roles: _r, ...rest } = sketch
  // Its folder was in the library it left.
  const moved = { ...rest, projectId, folderId: '', updatedAt: new Date().toISOString() }
  writeSketch(moved)
  removeSketch(LOOSE, sketchId)
  if (wasOnline) await sendUp(wasOnline)
  await sendSketch(moved)
  return { ok: true }
}
