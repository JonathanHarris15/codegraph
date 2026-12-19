// codegraph: feature put-project-on-github uses projects, members, project-repo, cloud, sync
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { putOnGithub, startWorkingCopy, type NewRepo } from '../modules/project-repo/index.js' // codegraph: wire makes the project repo's GitHub copy and pushes to it
import { findProject, putOnline } from '../modules/projects/index.js' // codegraph: wire finds the project, and marks it online
import { whoIsIn, type Changed } from '../modules/members/index.js' // codegraph: wire names the owner, and what a change came to
import { sendEverything } from '../modules/sync/index.js' // codegraph: wire sends everything online

/** Puts a project that is only on this computer online (ADR 0051): GitHub
 *  makes its project repo in the place the person chose and the history it has
 *  is pushed; the project keeps its id. A repo an earlier try made is pushed
 *  into again, not made twice, and a refusal leaves the project as it was.
 *  Where there is an online side, the project then goes there too, with its
 *  sketches, notes and layouts and whoever did so as its owner, as one made
 *  signed in does. */
export const putProjectOnGithub = async (projectId: string, where: NewRepo): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project) return { ok: false, problem: 'That project is not on this computer.' }
  // A project made before project repos has none yet; it starts here first.
  if (!project.projectRepo) {
    const problem = await startWorkingCopy(project)
    if (problem) return { ok: false, problem }
  }
  const put = await putOnGithub(projectId, where)
  if (!put.ok) return { ok: false, problem: put.problem ?? 'That did not work. Try again.' }
  const me = whoIsIn()
  if (isConnected() && me) {
    putOnline(projectId, me)
    await sendEverything(projectId)
  }
  return { ok: true }
}
