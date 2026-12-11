// codegraph: feature list-projects uses projects, repo, reader, cloud, members, machine, claude-code, instructions, github
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { installedSkills } from '../modules/claude-code/index.js' // codegraph: wire reads which skills are installed
import { SETUP } from '../modules/instructions/index.js' // codegraph: wire tells the setup this app gives
import { projectRepos, savedToken } from '../modules/github/index.js' // codegraph: wire finds the project repos the person can read
import { appVersion, olderVersion } from '../modules/machine/index.js' // codegraph: wire compares versions with this app
import { roleOf, whoIsIn, type Role } from '../modules/members/index.js' // codegraph: wire tells what the person may do
import { chooseBranch, listProjects as stored, takeProjectRepos, type Project, type ProjectMember } from '../modules/projects/index.js' // codegraph: wire reads the kept projects
import { listPoints, pointFor, type Point } from '../modules/reader/index.js' // codegraph: wire finds where each map opens
import { findWorkingCopy, isSetUp, readSoftwareSystem, type RepoFacts } from '../modules/repo/index.js' // codegraph: wire reads how each repo stands

/** How a working copy stands against the copy on GitHub. */
export type Cloud =
  | 'level'
  | 'behind'
  | 'ahead'
  | 'diverged'
  | 'no-upstream'
  | 'no-remote'
  | 'untracked'
  | 'missing'
  | 'not-here'

export type SoftwareSystemView = {
  id: string
  name: string
  path: string
  remote: string
  present: boolean
  tracked: boolean
  dirty: boolean
  /** The branch checked out in the folder. */
  branch: string
  /** Where its map opens: the branch last chosen for it, or the folder. */
  point: Point
  /** Its branches, each with where it is and how far from GitHub. */
  branches: Point[]
  /** The repo's main line, which the setup answers are read against. */
  mainLine: string
  ahead: number
  behind: number
  cloud: Cloud
  /** The repo has its codegraph config on its main line, whatever branch
   *  happens to be checked out here. */
  setUp: boolean
  /** Set up on the branch checked out here but not yet on the main line. */
  setUpHere: boolean
  configWritten: boolean
  /** The projects its config says it serves. */
  serves: string[]
  /** Its config names the project it sits in, by the project's short name. */
  namesThisProject: boolean
  taggedFiles: number
  sourceFiles: number
  /** With no working copy here, or its folder gone: a folder beside the
   *  project's other repos that is this repo, offered for linking. */
  found: string
  /** codegraph's skills here (ADR 0037): whether the repo turns them on for
   *  everyone on it, the version installed on this computer for it ('' for
   *  none), and whether that is older than this app. */
  skills: { on: boolean; installed: string; behind: boolean }
  /** The setup its config says it got ('' for none), named for the release
   *  that brought it; whether that is older than the setup this app gives, or
   *  newer than any it knows (ADRs 0039, 0044); and what an older one left on
   *  its main line. */
  setup: { version: string; behind: boolean; ahead: boolean; leftOver: string[] }
}

export type ProjectView = {
  id: string
  name: string
  /** What its repos call it in their config. */
  shortName: string
  createdAt: string
  systems: SoftwareSystemView[]
  /** Online for its members, not just on this computer. */
  online: boolean
  /** What the person signed in may do here. */
  role: Role | null
  ownerId: string
  members: ProjectMember[]
}

export const cloudOf = (facts: RepoFacts): Cloud => {
  if (!facts.present) return 'missing'
  if (!facts.tracked) return 'untracked'
  if (!facts.remote) return 'no-remote'
  if (!facts.hasUpstream) return 'no-upstream'
  if (facts.behind > 0 && facts.ahead > 0) return 'diverged'
  if (facts.behind > 0) return 'behind'
  if (facts.ahead > 0) return 'ahead'
  return 'level'
}

/** GitHub's last answer to which project repos the person can read, by
 *  project id, so a list asked for again within a minute does not ask again. */
let lastAsked: { token: string; at: number; ids: Set<string> } | null = null
const STILL_FRESH_MS = 60_000

/** Asks GitHub which project repos the person can read and takes them in (ADR
 *  0049). The ids GitHub listed, or null when nobody is signed in or GitHub
 *  could not be reached, when the projects last listed stand. */
const readableOnGithub = async (fetchFirst: boolean): Promise<Set<string> | null> => {
  const token = savedToken()
  if (!token) return null
  if (!fetchFirst && lastAsked?.token === token && Date.now() - lastAsked.at < STILL_FRESH_MS) return lastAsked.ids
  try {
    const found = await projectRepos(token)
    takeProjectRepos(found.map(({ repo, config }) => ({ id: config.id, name: config.name, shortName: config.shortName, remote: repo.fullName })))
    lastAsked = { token, at: Date.now(), ids: new Set(found.map((f) => f.config.id)) }
    return lastAsked.ids
  } catch {
    return lastAsked?.token === token ? lastAsked.ids : null
  }
}

/** A project shows unless its project repo is on GitHub and GitHub's latest
 *  answer left it out: the person can no longer read it. */
const stillReadable = (project: Project, readable: Set<string> | null): boolean =>
  !readable || !project.projectRepo?.remote || !project.projectRepo.pushed || readable.has(project.id)

/** Every project with the live state of each software system under it. Ask it to
 *  fetch first and it asks GitHub what it has before answering. Where there is an
 *  online side, projects need signing in to; none show for no one. */
export const listProjects = async (fetchFirst = false): Promise<ProjectView[]> => {
  const [app, readable] = await Promise.all([appVersion(), readableOnGithub(fetchFirst)])
  return Promise.all(
    (isConnected() && !whoIsIn() ? [] : stored().filter((p) => stillReadable(p, readable))).map(async (project) => ({
      online: project.online ?? false,
      role: roleOf(project, whoIsIn()?.id ?? ''),
      ownerId: project.ownerId ?? '',
      members: project.members ?? [],
      id: project.id,
      name: project.name,
      shortName: project.shortName,
      createdAt: project.createdAt,
      systems: await Promise.all(
        project.systems.map(async (system) => {
          const facts = await readSoftwareSystem(system.path, fetchFirst)
          const [chosen, points] = await Promise.all([pointFor(system.path, system.branch), listPoints(system.path)])
          if (chosen.moved) chooseBranch(project.id, system.id, chosen.branch)
          const beside = project.systems.map((s) => s.path).filter((p) => p && p !== system.path)
          const found = !facts.present ? await findWorkingCopy(system.remote, beside) : ''
          return {
            id: system.id,
            name: system.name,
            path: system.path,
            remote: system.remote || facts.remote,
            present: facts.present,
            tracked: facts.tracked,
            dirty: facts.dirty,
            branch: facts.branch,
            point: chosen.point,
            branches: points.filter((p) => p.kind !== 'commit'),
            mainLine: facts.mainLine,
            ahead: facts.ahead,
            behind: facts.behind,
            cloud: system.path ? cloudOf(facts) : 'not-here',
            setUp: isSetUp(facts),
            setUpHere: facts.setUpHere,
            configWritten: facts.configWritten,
            serves: facts.projects,
            namesThisProject: facts.projects.includes(project.shortName),
            taggedFiles: facts.taggedFiles,
            sourceFiles: facts.sourceFiles,
            found,
            skills: (() => {
              const installed = system.path ? installedSkills(system.path) : ''
              return { on: facts.skillsOn, installed, behind: olderVersion(installed, app) }
            })(),
            setup: {
              version: facts.setup,
              behind: isSetUp(facts) && (!facts.setup || olderVersion(facts.setup, SETUP)),
              ahead: isSetUp(facts) && Boolean(facts.setup) && olderVersion(SETUP, facts.setup),
              leftOver: facts.leftOver,
            },
          }
        }),
      ),
    })),
  )
}
