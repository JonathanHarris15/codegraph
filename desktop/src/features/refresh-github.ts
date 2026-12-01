// codegraph: feature refresh-github uses projects, repo, github
import { savedToken } from '../modules/github/index.js' // codegraph: wire gets the github token
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project's repos
import { fetchMirror, fetchWorkingCopy } from '../modules/repo/index.js' // codegraph: wire fetches from github

/** Asks GitHub what it has for a project's repos, so GitHub maps show branches
 *  that have moved on. Pulling and pushing stay with git. */
export const refreshGithub = async (projectId: string): Promise<void> => {
  const project = findProject(projectId)
  if (!project) return
  await Promise.all(
    project.systems.map(async (system) => {
      if (system.path) await fetchWorkingCopy(system.path)
      else if (system.remote) await fetchMirror(system.remote, savedToken(), true)
    }),
  )
}
