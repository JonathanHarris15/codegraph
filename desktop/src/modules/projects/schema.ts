// codegraph: module projects
// codegraph: store projects in files from projects.schema.json
import type { Role } from '../members/index.js' // codegraph: wire knows each member's role

/** One repo that belongs to a project. */
export type SoftwareSystem = {
  id: string
  /** What it is called: the folder's name, or the GitHub repo's name. */
  name: string
  /** Where it sits on this computer. Empty when it is only known from GitHub. */
  path: string
  /** owner/name on GitHub, where it has one. */
  remote: string
  /** The branch its map opens on, as a person last chose it; the one
   *  checked out when left out. */
  branch?: string
}

/** What came of linking a repo, or a working copy of one: linked, or why not. */
export type Linked = {
  ok: boolean
  /** The person closed the folder picker. */
  cancelled?: boolean
  /** Why it could not be linked, in words for the person. */
  problem?: string
  /** Linked, but codegraph is not turned on in it yet. */
  needsSetup?: boolean
  name?: string
}

/** A software system the project refers to but has no repo for, which a
 *  person agreed to. The code may call it by more than one name. */
export type ShallowSystem = {
  id: string
  name: string
  answersTo: string[]
}

/** Someone who uses the project's software, drawn beside its software systems.
 *  No code says who they are, so a member draws them (the term Person). */
export type Person = {
  id: string
  name: string
}

/** Someone on a project: known by GitHub, with what they may do here. */
export type ProjectMember = { id: string; login: string; name: string; avatar: string; role: Role }

/** A project's project repo (ADR 0045): its working copy here, and its copy
 *  on GitHub once it has one. */
export type ProjectRepo = {
  /** Where its working copy sits, in codegraph's own files folder. Only this computer's. */
  path: string
  /** owner/name on GitHub; '' while it is on this computer only (ADR 0051). */
  remote: string
  /** Its history has reached GitHub. False after a failed first push, so the
   *  next try pushes into the repo already made rather than making another. */
  pushed: boolean
}

/** A piece of work with one or more software systems under it. */
export type Project = {
  id: string
  name: string
  /** What its repos call it in their codegraph config (ADR 0008). It stays
   *  put when the project is renamed, so no repo has to change. */
  shortName: string
  createdAt: string
  systems: SoftwareSystem[]
  shallow: ShallowSystem[]
  people: Person[]
  /** Online, for its members, not just on this computer. It points at its owner
   *  and members, and does not sit under any of them (ADR 0016). */
  online?: boolean
  ownerId?: string
  members?: ProjectMember[]
  /** Its project repo, once it has one. */
  projectRepo?: ProjectRepo
}

/** Everything this computer remembers about the person's projects. */
export type ProjectsFile = {
  version: 2
  projects: Project[]
}

/** A project's name as a repo writes it: lower case, words joined by hyphens. */
export const shortNameOf = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'project'

export const emptyProjectsFile = (): ProjectsFile => ({ version: 2, projects: [] })
