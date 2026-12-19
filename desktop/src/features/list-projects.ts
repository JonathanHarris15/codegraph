// codegraph: feature list-projects uses projects, repo, reader, cloud, members, machine, claude-code, instructions, project-repo
import { isConnected } from '../modules/cloud/index.js' // codegraph: wire tells whether there is an online side
import { installedSkills } from '../modules/claude-code/index.js' // codegraph: wire reads which skills are installed
import { SETUP } from '../modules/instructions/index.js' // codegraph: wire tells the setup this app gives
import { appVersion, olderVersion } from '../modules/machine/index.js' // codegraph: wire compares versions with this app
import { roleOf, whoIsIn, type Role } from '../modules/members/index.js' // codegraph: wire tells what the person may do
import { projectsToShow } from '../modules/project-repo/index.js' // codegraph: wire reads the kept projects, with the project repos GitHub lets the person read
import { chooseBranch, isOnGithub, repoNameFor, type Project, type ProjectMember } from '../modules/projects/index.js' // codegraph: wire remembers the branch each map opens on, and tells how a project stands with GitHub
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
  /** How its project repo stands with GitHub: on it; made there but not yet
   *  pushed, as when the connection dropped; or on this computer only. With
   *  the repo it is in, and the repo's name there, or the one it would get. */
  github: { state: 'on' | 'unfinished' | 'none'; remote: string; repoName: string }
}

const githubOf = (project: Project): ProjectView['github'] => {
  const remote = project.projectRepo?.remote ?? ''
  return {
    state: isOnGithub(project) ? 'on' : remote ? 'unfinished' : 'none',
    remote,
    repoName: remote.split('/')[1] || repoNameFor(project.shortName),
  }
}

/** A project that is on this computer only: not online, and with no GitHub
 *  copy. It is nobody's in particular, so it shows with no one signed in. */
const onlyHere = (project: Project): boolean => !project.online && !isOnGithub(project)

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

/** Every project with the live state of each software system under it. Ask it to
 *  fetch first and it asks GitHub what it has before answering. Where there is an
 *  online side, projects others can reach need signing in to: no one signed
 *  in sees only those that are on this computer only (ADR 0051). */
export const listProjects = async (fetchFirst = false): Promise<ProjectView[]> => {
  const [app, projects] = await Promise.all([appVersion(), projectsToShow(fetchFirst)])
  return Promise.all(
    (isConnected() && !whoIsIn() ? projects.filter(onlyHere) : projects).map(async (project) => ({
      github: githubOf(project),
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
