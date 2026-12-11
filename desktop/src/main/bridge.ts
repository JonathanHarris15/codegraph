// codegraph: trigger bridge event
import type { IpcMain } from 'electron'
import { addMockup } from '../features/add-mockup.js' // codegraph: wire when the window asks
import { addToMap } from '../features/add-to-map.js' // codegraph: wire when the window asks
import { agreeShallowSystem } from '../features/agree-shallow-system.js' // codegraph: wire when the window asks
import { removeFromMap } from '../features/remove-from-map.js' // codegraph: wire when the window asks
import { renameOnMap } from '../features/rename-on-map.js' // codegraph: wire when the window asks
import { changeRole } from '../features/change-role.js' // codegraph: wire when the window asks
import { changeToken } from '../features/change-token.js' // codegraph: wire when the window asks
import { commitOntology } from '../features/commit-ontology.js' // codegraph: wire when the window asks
import { deleteAdr, deleteTerm, saveAdr, saveTerm } from '../features/save-ontology.js' // codegraph: wire when the window asks
import { showOntology } from '../features/show-ontology.js' // codegraph: wire when the window asks
import { showEntity } from '../features/show-entity.js' // codegraph: wire when the window asks
import { checkForUpdate } from '../features/check-for-update.js' // codegraph: wire when the window asks
import { reachDevServer } from '../features/reach-dev-server.js' // codegraph: wire when the window asks
import { chooseBranch } from '../features/choose-branch.js' // codegraph: wire when the window asks
import { cleanUpAgent } from '../features/clean-up-agent.js' // codegraph: wire when the window asks
import { connectAgent } from '../features/connect-agent.js' // codegraph: wire when the window asks
import { connectGithub } from '../features/connect-github.js' // codegraph: wire when the window asks
import { copySketch } from '../features/copy-sketch.js' // codegraph: wire when the window asks
import { createProject } from '../features/create-project.js' // codegraph: wire when the window asks
import { deleteFolder } from '../features/delete-folder.js' // codegraph: wire when the window asks
import { deleteProject } from '../features/delete-project.js' // codegraph: wire when the window asks
import { deleteSketch } from '../features/delete-sketch.js' // codegraph: wire when the window asks
import { dropProposal } from '../features/drop-proposal.js' // codegraph: wire when the window asks
import { editInstructions } from '../features/edit-instructions.js' // codegraph: wire when the window asks
import { fileSketch } from '../features/file-sketch.js' // codegraph: wire when the window asks
import { finishSignIn } from '../features/finish-sign-in.js' // codegraph: wire when the window asks
import { handOverProject } from '../features/hand-over-project.js' // codegraph: wire when the window asks
import { holdThings, letGoOfThings } from '../features/hold-thing.js' // codegraph: wire when the window asks
import { inviteMember } from '../features/invite-member.js' // codegraph: wire when the window asks
import { joinRoom } from '../features/join-room.js' // codegraph: wire when the window asks
import { cloneWorkingCopy } from '../features/clone-working-copy.js' // codegraph: wire when the window asks
import { forgetWorkingCopy } from '../features/forget-working-copy.js' // codegraph: wire when the window asks
import { linkSoftwareSystem } from '../features/link-software-system.js' // codegraph: wire when the window asks
import { linkWorkingCopy } from '../features/link-working-copy.js' // codegraph: wire when the window asks
import { unlinkSoftwareSystem } from '../features/unlink-software-system.js' // codegraph: wire when the window asks
import { listFolders } from '../features/list-folders.js' // codegraph: wire when the window asks
import { listGithubSoftwareSystems } from '../features/list-github-software-systems.js' // codegraph: wire when the window asks
import { listMySketches } from '../features/list-my-sketches.js' // codegraph: wire when the window asks
import { listPoints } from '../features/list-points.js' // codegraph: wire when the window asks
import { listProjects } from '../features/list-projects.js' // codegraph: wire when the window asks
import { listRevisions } from '../features/list-revisions.js' // codegraph: wire when the window asks
import { listSketches } from '../features/list-sketches.js' // codegraph: wire when the window asks
import { makeFolder } from '../features/make-folder.js' // codegraph: wire when the window asks
import { moveFolder } from '../features/move-folder.js' // codegraph: wire when the window asks
import { moveSketch } from '../features/move-sketch.js' // codegraph: wire when the window asks
import { openSketch } from '../features/open-sketch.js' // codegraph: wire when the window asks
import { putProjectOnGithub } from '../features/put-project-on-github.js' // codegraph: wire when the window asks
import { listRepoAccounts } from '../features/list-repo-accounts.js' // codegraph: wire when the window asks
import { suggestRepoName } from '../features/suggest-repo-name.js' // codegraph: wire when the window asks
import { putProjectOnline } from '../features/put-project-online.js' // codegraph: wire when the window asks
import { refreshGithub } from '../features/refresh-github.js' // codegraph: wire when the window asks
import { removeMember } from '../features/remove-member.js' // codegraph: wire when the window asks
import { renameFolder } from '../features/rename-folder.js' // codegraph: wire when the window asks
import { renameProject } from '../features/rename-project.js' // codegraph: wire when the window asks
import { resetInstructions } from '../features/reset-instructions.js' // codegraph: wire when the window asks
import { restoreRevision } from '../features/restore-revision.js' // codegraph: wire when the window asks
import { saveAnnotations } from '../features/save-annotations.js' // codegraph: wire when the window asks
import { saveArrangement } from '../features/save-arrangement.js' // codegraph: wire when the window asks
import { saveCardTypes } from '../features/save-card-types.js' // codegraph: wire when the window asks
import { saveSketch } from '../features/save-sketch.js' // codegraph: wire when the window asks
import { sayWhere } from '../features/say-where.js' // codegraph: wire when the window asks
import { shareSketch } from '../features/share-sketch.js' // codegraph: wire when the window asks
import { showAnnotations } from '../features/show-annotations.js' // codegraph: wire when the window asks
import { showArrangement } from '../features/show-arrangement.js' // codegraph: wire when the window asks
import { showCardTypes } from '../features/show-card-types.js' // codegraph: wire when the window asks
import { showInstructions } from '../features/show-instructions.js' // codegraph: wire when the window asks
import { showMap } from '../features/show-map.js' // codegraph: wire when the window asks
import { showSession } from '../features/show-session.js' // codegraph: wire when the window asks
import { signOutGithub } from '../features/sign-out-github.js' // codegraph: wire when the window asks
import { startSignIn } from '../features/start-sign-in.js' // codegraph: wire when the window asks
import { startSketch } from '../features/start-sketch.js' // codegraph: wire when the window asks
import { switchBranch } from '../features/switch-branch.js' // codegraph: wire when the window asks
import { watchProject } from '../features/watch-project.js' // codegraph: wire when the window asks
import { watchSketches } from '../features/watch-sketches.js' // codegraph: wire when the window asks
import { sayLooking } from '../features/say-looking.js' // codegraph: wire when the window asks
import { showAgents } from '../features/show-agents.js' // codegraph: wire when the window asks

/** Every feature the window may ask for, by the name it asks with. Each is
 *  its own channel, and nothing is done on the way but handing the call over;
 *  the preload builds the window's side from this, so the two cannot differ. */
export const FEATURES = {
  listProjects,
  createProject,
  linkSoftwareSystem,
  linkWorkingCopy,
  cloneWorkingCopy,
  forgetWorkingCopy,
  unlinkSoftwareSystem,
  connectGithub,
  connectAgent,
  cleanUpAgent,
  agreeShallowSystem,
  addToMap,
  renameOnMap,
  removeFromMap,
  signOutGithub,
  listGithubSoftwareSystems,
  showMap,
  listPoints,
  switchBranch,
  dropProposal,
  chooseBranch,
  changeToken,
  showOntology,
  showEntity,
  saveTerm,
  saveAdr,
  deleteTerm,
  deleteAdr,
  commitOntology,
  reachDevServer,
  showAnnotations,
  saveAnnotations,
  showInstructions,
  editInstructions,
  resetInstructions,
  showCardTypes,
  saveCardTypes,
  showArrangement,
  saveArrangement,
  listSketches,
  listFolders,
  makeFolder,
  renameFolder,
  moveFolder,
  deleteFolder,
  fileSketch,
  startSketch,
  openSketch,
  saveSketch,
  deleteSketch,
  addMockup,
  showSession,
  checkForUpdate,
  startSignIn,
  finishSignIn,
  putProjectOnline,
  putProjectOnGithub,
  listRepoAccounts,
  suggestRepoName,
  inviteMember,
  changeRole,
  removeMember,
  handOverProject,
  deleteProject,
  renameProject,
  refreshGithub,
  listRevisions,
  restoreRevision,
  listMySketches,
  moveSketch,
  copySketch,
  shareSketch,
  sayWhere,
  holdThings,
  letGoOfThings,
  sayLooking,
  showAgents,
}

export type Features = typeof FEATURES

/** The only crossing between the window and the features. */
export const openBridge = (ipcMain: IpcMain): void => {
  for (const [name, feature] of Object.entries(FEATURES))
    ipcMain.handle(name, (_event, ...args: unknown[]) => (feature as (...args: unknown[]) => unknown)(...args))
  // One watch a window at a time: the project it has open.
  const watching = new Map<number, () => void>()
  ipcMain.handle('watchProject', (event, projectId: string) => {
    const sender = event.sender
    watching.get(sender.id)?.()
    watching.set(sender.id, projectId ? watchProject(projectId, () => !sender.isDestroyed() && sender.send('project:changed')) : () => undefined)
    sender.once('destroyed', () => watching.get(sender.id)?.())
  })
  // One library of sketches a window at a time: what an agent draws there, and
  // where its cursor is.
  const watchingSketches = new Map<number, () => void>()
  ipcMain.handle('watchSketches', (event, library: string) => {
    const sender = event.sender
    watchingSketches.get(sender.id)?.()
    watchingSketches.set(sender.id, library ? watchSketches(library, () => !sender.isDestroyed() && sender.send('sketches:changed')) : () => undefined)
    sender.once('destroyed', () => watchingSketches.get(sender.id)?.())
  })
  // One room a window at a time: what it hears goes back to that window.
  ipcMain.handle('joinRoom', (event, id: string) => {
    const sender = event.sender
    sender.once('destroyed', () => void joinRoom('', () => undefined))
    return joinRoom(id, (now) => {
      if (!sender.isDestroyed()) sender.send('room:now', now)
    })
  })
}
