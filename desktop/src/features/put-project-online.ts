// codegraph: feature put-project-online uses projects, members, cloud, sync, project-repo
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { whoIsIn, type Changed } from '../modules/members/index.js' // codegraph: wire names the owner
import { putOnGithub, startHere, type NewRepo } from '../modules/project-repo/index.js' // codegraph: wire makes the project repo's GitHub copy and pushes to it
import { findProject, putOnline } from '../modules/projects/index.js' // codegraph: wire marks the project online
import { sendEverything } from '../modules/sync/index.js' // codegraph: wire sends everything online

/** Puts a project that is only on this computer online.
 *
 *  Told where its GitHub copy goes, it makes the project repo's GitHub repo
 *  there and pushes the history it has; the project keeps its id. A repo an
 *  earlier try made is pushed into again, not made twice, and a refusal leaves
 *  the project as it was (ADR 0051).
 *
 *  Told nowhere, it puts the project on the online side as before, with its
 *  sketches, notes and layouts, and whoever does so as its owner. That half
 *  goes when Firebase project storage does (CG-24). */
export const putProjectOnline = async (projectId: string, github?: NewRepo): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project) return { ok: false, problem: 'That project is not on this computer.' }
  if (github) {
    // A project made before project repos has none yet; it starts here first.
    if (!project.projectRepo && !(await startHere(project))) return { ok: false, problem: 'Could not start the project’s repo on this computer. Is git installed?' }
    const put = await putOnGithub(projectId, github)
    return put.ok ? { ok: true } : { ok: false, problem: put.problem ?? 'That did not work. Try again.' }
  }
  const me = whoIsIn()
  if (!isConnected() || !me) return { ok: false, problem: 'Sign in first.' }
  putOnline(projectId, me)
  await sendEverything(projectId)
  return { ok: true }
}
