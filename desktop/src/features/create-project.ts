// codegraph: feature create-project uses projects, cloud, members, sync
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { whoIsIn } from '../modules/members/index.js' // codegraph: wire names the owner
import { addProject, putOnline } from '../modules/projects/index.js' // codegraph: wire starts the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the project online

/** Starts an empty project and hands back its id, so the page can open it
 *  and ask for the first software system. Its short name, what its repos call
 *  it, comes from its name unless one is given. Where there is an online side a
 *  project goes online from the start, with whoever made it as its owner. */
export const createProject = async (name: string, shortName = ''): Promise<{ id: string }> => {
  const project = addProject(name, shortName)
  const me = whoIsIn()
  if (isConnected() && me) {
    putOnline(project.id, me)
    await sendProject(project.id)
  }
  return { id: project.id }
}
