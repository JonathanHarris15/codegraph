// codegraph: feature create-project uses projects, cloud, members, sync, project-repo
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { whoIsIn } from '../modules/members/index.js' // codegraph: wire names the owner
import { forgetHere, putOnGithub, startHere, type NewRepo } from '../modules/project-repo/index.js' // codegraph: wire makes the project's project repo
import { addProject, putOnline, removeProject } from '../modules/projects/index.js' // codegraph: wire starts the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the project online

/** Starts an empty project with its project repo, and hands back its id, so
 *  the page can open it and ask for the first software system. Its short name,
 *  what its repos call it, comes from its name unless one is given.
 *
 *  Told where its GitHub copy goes, it makes that too, signed in (ADR 0049);
 *  otherwise the project repo is on this computer only until it is put online
 *  (ADR 0051). When GitHub refuses, nothing is kept and the id is ''. When
 *  GitHub made the repo but the first push failed, the project is kept and
 *  the problem says to try putting it online again. */
export const createProject = async (name: string, shortName = '', github?: NewRepo): Promise<{ id: string; problem?: string }> => {
  const project = addProject(name, shortName)
  const undo = (problem: string): { id: string; problem: string } => {
    removeProject(project.id)
    forgetHere(project.id)
    return { id: '', problem }
  }
  if (!(await startHere(project))) return undo('Could not start the project’s repo on this computer. Is git installed?')
  if (github) {
    const put = await putOnGithub(project.id, github)
    if (!put.made) return undo(put.problem ?? 'GitHub would not make the repo.')
    if (!put.ok) return { id: project.id, problem: put.problem ?? '' }
  }
  const me = whoIsIn()
  if (isConnected() && me) {
    putOnline(project.id, me)
    await sendProject(project.id)
  }
  return { id: project.id }
}
