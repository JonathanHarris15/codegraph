// codegraph: module project-repo
// codegraph: front door startHere, forgetHere, putOnGithub, keepInSketchesRepo, listSystem, unlistSystem, NewRepo, PutOnGithub
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { makeProjectRepo, problemWithGithub, savedToken, whoAmI } from '../github/index.js' // codegraph: wire makes the project repo's GitHub copy
import { findProject, keepProjectRepo, type Project } from '../projects/index.js' // codegraph: wire remembers each project's project repo
import { changeProjectConfig, isPushed, projectRepoFolder, pushProjectRepo, startProjectRepo } from '../repo/index.js' // codegraph: wire makes and pushes the working copy

/** Where a person asked for a project repo's GitHub copy to go: an
 *  organisation they belong to, or their own account when none is named, and
 *  its name, `<short name>-project` when none is given. */
export type NewRepo = { organisation?: string; repoName?: string }

/** What came of putting a project repo on GitHub. `made` says whether GitHub
 *  made the repo, so a refusal can be told from a push that failed after. */
export type PutOnGithub = { ok: boolean; made: boolean; problem?: string }

/** Makes a project's project repo on this computer, with its root config
 *  naming it, and remembers it. False when git would not. */
export const startHere = async (project: Project): Promise<boolean> => {
  const path = projectRepoFolder(project.id)
  const started = await startProjectRepo(path, { id: project.id, name: project.name, shortName: project.shortName, systems: [] })
  if (started) keepProjectRepo(project.id, { path, remote: '', pushed: false })
  return started
}

/** Throws away a project repo this computer started, as when the project it
 *  was for is not kept after all. */
export const forgetHere = (projectId: string): void => {
  const path = projectRepoFolder(projectId)
  if (path) rmSync(path, { recursive: true, force: true })
}

/** Gives a project repo its GitHub copy and pushes its whole history there
 *  (ADRs 0049, 0051). One already made by an earlier try whose push failed is
 *  pushed into again, never made twice: GitHub's `repo` scope cannot delete a
 *  repo, so a second would be left lying about. */
export const putOnGithub = async (projectId: string, where: NewRepo): Promise<PutOnGithub> => {
  const token = savedToken()
  if (!token) return { ok: false, made: false, problem: 'Sign in to GitHub first.' }
  const project = findProject(projectId)
  const here = project?.projectRepo
  if (!project || !here) return { ok: false, made: false, problem: 'That project has no project repo on this computer.' }
  if (here.remote && here.pushed) return { ok: true, made: true }

  let remote = here.remote
  if (!remote) {
    try {
      const made = await makeProjectRepo(token, { name: where.repoName?.trim() || `${project.shortName}-project`, ...(where.organisation ? { organisation: where.organisation } : {}) })
      remote = made.fullName
    } catch (refusal) {
      return { ok: false, made: false, problem: problemWithGithub(refusal) }
    }
    keepProjectRepo(projectId, { ...here, remote, pushed: false })
  }
  const reach = await pushProjectRepo(here.path, remote, token)
  if (reach !== 'open')
    return {
      ok: false,
      made: true,
      problem: `GitHub made ${remote}, but the project could not be pushed to it${reach === 'offline' ? ': GitHub could not be reached' : ''}. It is safe on this computer; try putting it online again.`,
    }
  keepProjectRepo(projectId, { ...here, remote, pushed: true })
  return { ok: true, made: true }
}

/** The name of each member's loose sketches repo, in their own account (ADR 0050). */
const SKETCHES_REPO = 'codegraph-sketches'

/** Where this computer keeps the working copy of the member's loose sketches
 *  repo, beside the project repos. No project's id is ever this. */
const SKETCHES_HERE = 'loose-sketches'

/** Keeps a loose sketch the member has just made in their loose sketches repo,
 *  making that repo the first time: private, in their own account, laid out as
 *  a project repo is, with the sketch in its first commit (ADR 0050). It is not
 *  marked as a project repo, so it is never listed as a project. Signed out,
 *  nothing is made and the sketch stays on this computer. Changes after the
 *  first commit are working alone's to make (CG-15). Never throws: the sketch
 *  is kept here whatever GitHub says. */
export const keepInSketchesRepo = async (sketchId: string, text: string): Promise<void> => {
  const token = savedToken()
  const path = projectRepoFolder(SKETCHES_HERE)
  if (!token || !path) return
  try {
    if (existsSync(join(path, '.git'))) {
      // Made before, but its first push never got there: try it again.
      if (!(await isPushed(path))) await pushProjectRepo(path, `${await whoAmI(token)}/${SKETCHES_REPO}`, token)
      return
    }
    const made = await makeProjectRepo(token, { name: SKETCHES_REPO, marked: false })
    const config = { id: SKETCHES_HERE, name: 'Loose sketches', shortName: SKETCHES_REPO, systems: [] }
    if (!(await startProjectRepo(path, config, { [`sketches/${sketchId}.json`]: text }))) return
    await pushProjectRepo(path, made.fullName, token)
  } catch {
    // GitHub refused or could not be reached; the sketch is still kept here.
  }
}

/** Lists a software system in its project's root config, by an id and its
 *  GitHub repo, in a commit (ADR 0049). A repo with no GitHub copy has no
 *  address for a code repo's check to find it by, so it is not listed. */
export const listSystem = async (projectId: string, systemId: string, remote: string): Promise<boolean> => {
  const path = findProject(projectId)?.projectRepo?.path
  if (!path || !remote) return false
  return changeProjectConfig(
    path,
    (config) => (config.systems.some((s) => s.id === systemId) ? config : { ...config, systems: [...config.systems, { id: systemId, repo: remote }] }),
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
