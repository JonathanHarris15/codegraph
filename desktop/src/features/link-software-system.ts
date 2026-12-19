// codegraph: feature link-software-system uses projects, repo, machine, members, sync, project-repo
import { askForFolder } from '../modules/machine/index.js' // codegraph: wire asks the person for a folder
import { iMay } from '../modules/members/index.js' // codegraph: wire checks the member may add a repo
import { listSystem } from '../modules/project-repo/index.js' // codegraph: wire lists the system in the project repo's root config
import { addSoftwareSystem, findProject, type Linked } from '../modules/projects/index.js' // codegraph: wire puts the repo on the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online
import { folderName, isRepo, isSetUp, readSoftwareSystem } from '../modules/repo/index.js' // codegraph: wire checks the folder is a git repo

/** Puts a repo already on this computer into a project. A folder git does
 *  not track is refused: a software system in a project is a tracked repo.
 *  One with a GitHub copy is listed in the project repo's root config too. */
export const linkSoftwareSystem = async (projectId: string, path?: string): Promise<Linked> => {
  const folder = path && path.length > 0 ? path : await askForFolder()
  if (!folder) return { ok: false, cancelled: true }

  if (!isRepo(folder)) {
    return {
      ok: false,
      problem:
        folderName(folder) +
        ' is not tracked by git. Run git init in it, or pick the folder that holds the .git folder.',
    }
  }

  const facts = await readSoftwareSystem(folder)
  const project = findProject(projectId)
  // A viewer can still link a working copy of a repo already on the project.
  const already = project?.systems.some((s) => s.remote && s.remote === facts.remote)
  if (project && !already && !iMay(project, 'add-repo'))
    return { ok: false, problem: 'A viewer cannot add a repo to this project.' }
  const added = addSoftwareSystem(projectId, {
    name: folderName(folder),
    path: folder,
    remote: facts.remote,
  })
  if (!already) {
    await listSystem(projectId, added.id, added.remote)
    await sendProject(projectId)
  }
  return { ok: true, needsSetup: !isSetUp(facts) && !facts.setUpHere, name: added.name }
}
