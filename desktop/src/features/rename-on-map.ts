// codegraph: feature rename-on-map uses projects, sync, members
import { iMay } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { findProject, renameDrawn } from '../modules/projects/index.js' // codegraph: wire renames it on the map
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Renames a person or a shallow software system on a project's map. What the
 *  code reads is named in the code, so nothing else is renamed here. */
export const renameOnMap = async (projectId: string, id: string, name: string): Promise<void> => {
  const project = findProject(projectId)
  if (!project || !iMay(project, 'draw')) return
  renameDrawn(projectId, id, name)
  await sendProject(projectId)
}
