// codegraph: feature restore-revision uses members, projects, sync
import { iMay, type Changed } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import { restoreRevision as restore } from '../modules/sync/index.js' // codegraph: wire puts the revision back

/** Puts something back as a revision left it. That is a new revision of its own,
 *  so it can be gone back on. */
export const restoreRevision = async (projectId: string, revisionId: string): Promise<Changed> => {
  const project = findProject(projectId)
  if (!project || !iMay(project, 'draw')) return { ok: false, problem: 'Only someone who can edit this project can restore a version.' }
  return (await restore(projectId, revisionId)) ? { ok: true } : { ok: false, problem: 'That version could not be found.' }
}
