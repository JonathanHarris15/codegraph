// codegraph: feature watch-project uses projects, machine, agents
import { agentsFolder } from '../modules/agents/index.js' // codegraph: wire finds where agents say they are
import { madeFolder, watchFolders } from '../modules/machine/index.js' // codegraph: wire watches the folders for changes
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project's repos

/** Tells the canvas when a project's map may have changed: a file in one
 *  of its repos, a checkout or a commit, or an agent saying where it is.
 *  Hands back how to stop. */
export const watchProject = (projectId: string, onChange: () => void): (() => void) => {
  const project = findProject(projectId)
  if (!project) return () => undefined
  const agents = madeFolder(agentsFolder())
  return watchFolders([...project.systems.map((s) => s.path), agents], onChange)
}
