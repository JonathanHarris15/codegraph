// codegraph: feature choose-branch uses projects

import { chooseBranch as remember } from '../modules/projects/index.js' // codegraph: wire remembers the branch

/** Remembers which branch a software system's map opens on, from the
 *  projects page or the canvas. It does not touch the folder. */
export const chooseBranch = async (projectId: string, systemId: string, branch: string): Promise<void> => {
  remember(projectId, systemId, branch)
}
