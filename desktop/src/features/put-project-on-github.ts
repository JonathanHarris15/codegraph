// codegraph: feature put-project-on-github uses projects, members, project-repo
import { putOnGithub, startWorkingCopy, type NewRepo } from '../modules/project-repo/index.js' // codegraph: wire makes the project repo's GitHub copy and pushes to it
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import type { Changed } from '../modules/members/index.js' // codegraph: wire names what a change came to

/** Gives a project that is only on this computer its GitHub copy, in the place
 *  the person chose: GitHub makes its project repo there and the history it
 *  has is pushed; the project keeps its id. A repo an earlier try made is
 *  pushed into again, not made twice, and a refusal leaves the project as it
 *  was (ADR 0051). */
export const putProjectOnGithub = async (projectId: string, where: NewRepo): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project) return { ok: false, problem: 'That project is not on this computer.' }
  // A project made before project repos has none yet; it starts here first.
  if (!project.projectRepo) {
    const problem = await startWorkingCopy(project)
    if (problem) return { ok: false, problem }
  }
  const put = await putOnGithub(projectId, where)
  return put.ok ? { ok: true } : { ok: false, problem: put.problem ?? 'That did not work. Try again.' }
}
