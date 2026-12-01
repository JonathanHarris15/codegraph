// codegraph: feature change-role uses members, projects, sync
import { iMay, whoIsIn, type Changed, type Role } from '../modules/members/index.js' // codegraph: wire checks the member may change roles
import { findProject, keepProject } from '../modules/projects/index.js' // codegraph: wire keeps the new role
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Changes what a member may do on a project. The owner's role does not change
 *  here: that is handing over. */
export const changeRole = async (projectId: string, memberId: string, role: Exclude<Role, 'owner'>): Promise<Changed> => {
  const me = whoIsIn()
  const project = findProject(projectId)
  if (!me || !project?.online) return { ok: false, problem: 'That project is not online.' }
  if (!iMay(project, 'invite')) return { ok: false, problem: 'Only an owner or co-owner can change a role.' }
  if (project.ownerId === memberId) return { ok: false, problem: 'Hand the project over to change who owns it.' }
  keepProject({ ...project, members: project.members?.map((m) => (m.id === memberId ? { ...m, role } : m)) ?? [] })
  await sendProject(projectId)
  return { ok: true }
}
