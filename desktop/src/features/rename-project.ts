// codegraph: feature rename-project uses members, projects, sync, project-repo
import { iMay, type Changed } from '../modules/members/index.js' // codegraph: wire checks the member may rename
import { findProject, renameProject as rename } from '../modules/projects/index.js' // codegraph: wire renames the project
import { renameInConfig } from '../modules/project-repo/index.js' // codegraph: wire renames it in its root config
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Gives a project a new name, for everyone on it. Its short name stays, so no
 *  repo has to change. A viewer may not. */
export const renameProject = async (projectId: string, name: string): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project) return { ok: false, problem: 'That project is not on this computer.' }
  if (!name.trim()) return { ok: false, problem: 'Give it a name.' }
  if (project.online && !iMay(project, 'rename')) return { ok: false, problem: 'A viewer cannot rename a project.' }
  rename(projectId, name)
  await renameInConfig(projectId, name)
  await sendProject(projectId)
  return { ok: true }
}
