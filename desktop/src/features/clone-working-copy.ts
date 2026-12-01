// codegraph: feature clone-working-copy uses projects, repo, machine, github
import { dirname, join } from 'node:path'
import { savedToken } from '../modules/github/index.js' // codegraph: wire gets the github token
import { askForFolder, isThere } from '../modules/machine/index.js' // codegraph: wire asks the person for a folder
import { findProject, placeWorkingCopy, type Linked } from '../modules/projects/index.js' // codegraph: wire links the clone as the working copy
import { cloneWorkingCopy as clone } from '../modules/repo/index.js' // codegraph: wire clones the repo from github

/** Clones a repo on the project from GitHub into a folder the person picks,
 *  named for the repo, and links it as this computer's working copy. The
 *  picker opens where the project's other repos sit. */
export const cloneWorkingCopy = async (projectId: string, systemId: string): Promise<Linked> => {
  const project = findProject(projectId)
  const system = project?.systems.find((s) => s.id === systemId)
  if (!project || !system) return { ok: false, problem: 'That repo is not on this project any more.' }
  if (!system.remote) return { ok: false, problem: `${system.name} has no GitHub copy to clone.` }
  const beside = project.systems.find((s) => s.path && isThere(s.path))?.path
  const parent = await askForFolder({
    title: `Pick the folder to clone ${system.remote} into`,
    button: 'Clone here',
    ...(beside ? { startAt: dirname(beside) } : {}),
  })
  if (!parent) return { ok: false, cancelled: true }

  const repoName = system.remote.split('/').pop() ?? system.name
  const into = join(parent, repoName)
  if (isThere(into))
    return { ok: false, problem: `There is already a folder named ${repoName} there. If it is ${system.remote}, use Link folder instead.` }
  const reach = await clone(system.remote, into, savedToken())
  if (reach === 'offline') return { ok: false, problem: `Could not reach GitHub to clone ${system.remote}. Try again once you are online.` }
  if (reach === 'no-access')
    return { ok: false, problem: `GitHub would not hand over ${system.remote}. Check you are signed in as someone it lets into the repo.` }
  placeWorkingCopy(projectId, systemId, into)
  return { ok: true, name: system.name }
}
