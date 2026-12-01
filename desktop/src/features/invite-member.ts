// codegraph: feature invite-member uses github, members, projects, sync
import { findAccount, problemWithGithub, savedToken } from '../modules/github/index.js' // codegraph: wire finds the person on github
import { iMay, whoIsIn, type Changed, type Role } from '../modules/members/index.js' // codegraph: wire checks the member may invite
import { findProject, keepProject } from '../modules/projects/index.js' // codegraph: wire puts the new member on the project
import { sendProject } from '../modules/sync/index.js' // codegraph: wire sends the change online

/** Puts someone on a project by their GitHub username, whether or not they have
 *  ever opened the app: the project is there when they first sign in. Owner is
 *  not a role to invite anyone to; that is handing over. */
export const inviteMember = async (projectId: string, login: string, role: Exclude<Role, 'owner'>): Promise<Changed> => {
  const me = whoIsIn()
  const project = findProject(projectId)
  if (!me || !project?.online) return { ok: false, problem: 'That project is not online.' }
  if (!iMay(project, 'invite')) return { ok: false, problem: 'Only an owner or co-owner can invite someone.' }
  try {
    const account = await findAccount(savedToken(), login)
    if (!account) return { ok: false, problem: `GitHub has no one called ${login.trim()}.` }
    if (project.members?.some((m) => m.id === account.id)) return { ok: false, problem: `${account.name} is already on this project.` }
    keepProject({ ...project, members: [...(project.members ?? []), { ...account, role }] })
    await sendProject(projectId)
    return { ok: true }
  } catch (refusal) {
    return { ok: false, problem: problemWithGithub(refusal) }
  }
}
