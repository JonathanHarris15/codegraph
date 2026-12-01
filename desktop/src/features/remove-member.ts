// codegraph: feature remove-member uses members, projects, sync
import { iMay, whoIsIn, type Changed } from '../modules/members/index.js' // codegraph: wire checks the member may take someone off
import { findProject, keepProject } from '../modules/projects/index.js' // codegraph: wire takes the member off the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Takes a member off a project; anyone may take themselves off, but the owner,
 *  who must hand it over first. */
export const removeMember = async (projectId: string, memberId: string): Promise<Changed> => {
  const me = whoIsIn()
  const project = findProject(projectId)
  if (!me || !project?.online) return { ok: false, problem: 'That project is not online.' }
  if (project.ownerId === memberId) return { ok: false, problem: 'Hand the project over before its owner can leave.' }
  if (memberId !== me.id && !iMay(project, 'invite')) return { ok: false, problem: 'Only an owner or co-owner can take someone off.' }
  keepProject({ ...project, members: project.members?.filter((m) => m.id !== memberId) ?? [] })
  await sendProject(projectId)
  return { ok: true }
}
