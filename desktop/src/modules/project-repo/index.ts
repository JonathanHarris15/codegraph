// codegraph: module project-repo
// codegraph: front door startWorkingCopy, dropWorkingCopy, putOnGithub, projectsToShow, listSystem, unlistSystem, renameInConfig, forgetGithubAnswer, NewRepo, GithubCopyMade
import { makeRepo, markAsProjectRepo, problemWithGithub, projectRepos, savedToken } from '../github/index.js' // codegraph: wire makes and finds project repos on GitHub
import { findProject, isOnGithub, keepProjectRepo, listProjects, repoNameFor, takeProjectRepos, type Project } from '../projects/index.js' // codegraph: wire remembers each project's project repo
import { changeProjectConfig, projectRepoFolder, pushRepo, removeFolder, startRepo } from '../repo/index.js' // codegraph: wire makes, changes and pushes the working copy

/** Where a person asked for a project repo's GitHub copy to go: an
 *  organisation they belong to, or their own account when none is named, and
 *  its name, `<short name>-project` when none is given. */
export type NewRepo = { organisation?: string; repoName?: string }

/** What came of giving a project repo its GitHub copy. `made` says whether
 *  GitHub made the repo, so a refusal can be told from a push that failed after. */
export type GithubCopyMade = { ok: boolean; made: boolean; problem?: string }

/** Starts a project's project repo on this computer, with its root config
 *  naming it, and remembers it. Why not, in words for the person, or ''. */
export const startWorkingCopy = async (project: Project): Promise<string> => {
  const path = projectRepoFolder(project.id)
  const config = { id: project.id, name: project.name, shortName: project.shortName, systems: [] }
  if (!(await startRepo(path, { config, message: `Start the ${project.name} project` }))) return 'Could not start the project’s repo on this computer. Is git installed?'
  keepProjectRepo(project.id, { path, remote: '', pushed: false })
  return ''
}

/** Throws away a project repo's working copy this computer started, as when
 *  the project it was for is not kept after all. */
export const dropWorkingCopy = (projectId: string): void => {
  const path = projectRepoFolder(projectId)
  removeFolder(path)
}

/** Gives a project repo its GitHub copy, marks it as a project repo and pushes
 *  its whole history there (ADRs 0049, 0051). Once GitHub has made the repo it
 *  is remembered at once, so whatever fails after, marking or pushing, the next
 *  try finishes it in that same repo rather than making a second: GitHub's
 *  `repo` scope cannot delete a repo, so a second would be left lying about. */
export const putOnGithub = async (projectId: string, where: NewRepo): Promise<GithubCopyMade> => {
  const token = savedToken()
  if (!token) return { ok: false, made: false, problem: 'Sign in to GitHub first.' }
  const project = findProject(projectId)
  const here = project?.projectRepo
  if (!project || !here) return { ok: false, made: false, problem: 'That project has no project repo on this computer.' }
  if (isOnGithub(project)) return { ok: true, made: true }

  let remote = here.remote
  if (!remote) {
    try {
      const organisation = where.organisation ? { organisation: where.organisation } : {}
      remote = (await makeRepo(token, { name: where.repoName?.trim() || repoNameFor(project.shortName), ...organisation })).fullName
    } catch (refusal) {
      return { ok: false, made: false, problem: problemWithGithub(refusal) }
    }
    keepProjectRepo(projectId, { ...here, remote, pushed: false })
  }
  const tryAgain = 'It is safe on this computer; try putting it online again.'
  try {
    await markAsProjectRepo(token, remote)
  } catch (refusal) {
    return { ok: false, made: true, problem: `${problemWithGithub(refusal)} ${tryAgain}` }
  }
  const reach = await pushRepo(here.path, remote, token)
  if (reach !== 'open')
    return { ok: false, made: true, problem: `GitHub made ${remote}, but the project could not be pushed to it${reach === 'offline' ? ': GitHub could not be reached' : ''}. ${tryAgain}` }
  keepProjectRepo(projectId, { ...here, remote, pushed: true })
  // GitHub's last answer was read before this repo was there. It is on GitHub
  // now, so the answer is told of it, or the list would hide the project as
  // one the person can no longer read until GitHub is asked again.
  lastAsked?.ids.add(projectId)
  return { ok: true, made: true }
}

/** GitHub's last answer to which project repos the person can read, by
 *  project id, so a list asked for again within a minute does not ask again.
 *  `complete` is false when GitHub was not read to the end. */
type Answer = { token: string; at: number; ids: Set<string>; complete: boolean }
let lastAsked: Answer | null = null
const STILL_FRESH_MS = 60_000

/** Asks GitHub which project repos the person can read and takes them in. The
 *  last answer, or null when nobody is signed in or GitHub has not answered. */
const askGithub = async (fetchFirst: boolean): Promise<Answer | null> => {
  const token = savedToken()
  if (!token) return null
  const fresh = lastAsked?.token === token && Date.now() - lastAsked.at < STILL_FRESH_MS
  if (fresh && !fetchFirst) return lastAsked
  try {
    const { found, complete } = await projectRepos(token)
    takeProjectRepos(found.map(({ repo, config }) => ({ id: config.id, name: config.name, shortName: config.shortName, remote: repo.fullName })))
    lastAsked = { token, at: Date.now(), ids: new Set(found.map((f) => f.config.id)), complete }
  } catch {
    // GitHub could not be reached: the projects it last listed stand.
  }
  return lastAsked?.token === token ? lastAsked : null
}

/** Forgets GitHub's last answer, as a test starting afresh needs. */
export const forgetGithubAnswer = (): void => {
  lastAsked = null
}

/** The projects to list (ADR 0049): every one this computer keeps, taking in
 *  the project repos GitHub lets the person read, and leaving out one whose
 *  project repo is on GitHub when GitHub, read to the end, no longer lists it:
 *  the person can no longer read it. Offline, the projects last listed stand. */
export const projectsToShow = async (fetchFirst = false): Promise<Project[]> => {
  const answer = await askGithub(fetchFirst)
  const gone = (project: Project): boolean => Boolean(answer?.complete && isOnGithub(project) && !answer.ids.has(project.id))
  return listProjects().filter((project) => !gone(project))
}

/** Lists a software system in its project's root config, by an id and its
 *  GitHub copy, in a commit (ADR 0049). A repo with no GitHub copy has no
 *  address for a code repo's check to find it by, so it is not listed. */
export const listSystem = async (projectId: string, systemId: string, remote: string): Promise<boolean> => {
  const path = findProject(projectId)?.projectRepo?.path
  if (!path || !remote) return false
  return changeProjectConfig(
    path,
    (config) => (config.systems.some((s) => s.id === systemId) ? config : { ...config, systems: [...config.systems, { id: systemId, remote }] }),
    `Link ${remote}`,
  )
}

/** Takes a software system out of its project's root config, in a commit.
 *  Asked before the system is taken off the project, while its repo is known. */
export const unlistSystem = async (projectId: string, systemId: string): Promise<boolean> => {
  const project = findProject(projectId)
  const path = project?.projectRepo?.path
  if (!path) return false
  const remote = project.systems.find((s) => s.id === systemId)?.remote
  return changeProjectConfig(path, (config) => ({ ...config, systems: config.systems.filter((s) => s.id !== systemId) }), `Unlink ${remote || 'a software system'}`)
}

/** Renames a project in its root config, the truth for its name (ADR 0049), in
 *  a commit. Its short name stays, so no code repo has to change. */
export const renameInConfig = async (projectId: string, name: string): Promise<boolean> => {
  const path = findProject(projectId)?.projectRepo?.path
  if (!path) return false
  return changeProjectConfig(path, (config) => ({ ...config, name }), `Rename the project ${name}`)
}
