// codegraph: feature copy-sketch uses sketches, sync
import { randomUUID } from 'node:crypto'
import { copySketchFiles, LOOSE, readSketch, writeSketch, type Sketch } from '../modules/sketches/index.js' // codegraph: wire copies the sketch and its files
import { sendSketch } from '../modules/sync/index.js' // codegraph: wire sends the copy online

/** Copies a sketch to this member's own library: one shared with them, so it can
 *  be opened offline, or one from a project, to take further alone. */
export const copySketch = async (projectId: string, sketchId: string): Promise<Sketch | null> => {
  const sketch = readSketch(projectId, sketchId)
  if (!sketch) return null
  const { ownerId: _o, members: _m, memberIds: _i, roles: _r, ...rest } = sketch
  const now = new Date().toISOString()
  const copy: Sketch = { ...rest, id: randomUUID(), projectId: LOOSE, folderId: '', name: `${sketch.name} (copy)`, createdAt: now, updatedAt: now }
  copySketchFiles({ projectId, sketchId }, { projectId: LOOSE, sketchId: copy.id })
  writeSketch(copy)
  await sendSketch(copy)
  return copy
}
