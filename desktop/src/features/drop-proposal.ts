// codegraph: feature drop-proposal uses projects, reader, repo
import { listProjects } from '../modules/projects/index.js' // codegraph: wire finds the software system's folder
import { live, readMap } from '../modules/reader/index.js' // codegraph: wire checks there is a proposal
import { removeProposal } from '../modules/repo/index.js' // codegraph: wire throws the proposal away

export type Dropped = { ok: boolean; problem: string }

/** Throws away the proposal in a software system's folder, for a person
 *  who no longer wants it built. The branch and its code stay; the change
 *  is left for them to commit. */
export const dropProposal = async (projectId: string, systemId: string): Promise<Dropped> => {
  const system = listProjects()
    .find((p) => p.id === projectId)
    ?.systems.find((s) => s.id === systemId)
  if (!system?.path) return { ok: false, problem: 'That software system is not on this computer.' }
  if (!(await readMap(system.path, live)).proposal)
    return { ok: false, problem: 'There is no proposal in this folder to throw away.' }
  removeProposal(system.path)
  return { ok: true, problem: '' }
}
