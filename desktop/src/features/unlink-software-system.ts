// codegraph: feature unlink-software-system uses projects, members, sync, project-repo
import { iMay, type Changed } from '../modules/members/index.js' // codegraph: wire checks the member may take a repo off
import { unlistSystem } from '../modules/project-repo/index.js' // codegraph: wire takes the system out of the project repo's root config
import { findProject, removeSoftwareSystem } from '../modules/projects/index.js' // codegraph: wire takes the repo off the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Takes a repo off a project, for every member. Whoever may add a repo may
 *  take one off. No folder and no code is touched; linking it again puts it
 *  back. It comes out of the project repo's root config too. */
export const unlinkSoftwareSystem = async (projectId: string, systemId: string): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project?.systems.some((s) => s.id === systemId)) return { ok: false, problem: 'That repo is not on this project any more.' }
  if (!iMay(project, 'add-repo')) return { ok: false, problem: 'A viewer cannot take a repo off this project.' }
  await unlistSystem(projectId, systemId)
  removeSoftwareSystem(projectId, systemId)
  await sendProject(projectId)
  return { ok: true }
}
