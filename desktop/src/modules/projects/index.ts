// codegraph: module projects
// codegraph: front door useFolder, listProjects, findProject, addProject, putOnline, renameProject, keepProject, removeProject, addSoftwareSystem, placeWorkingCopy, removeSoftwareSystem, chooseBranch, knownRemotes, addShallowSystem, newShallowSystem, addPerson, renameDrawn, removeDrawn, keepProjectRepo, takeProjectRepos, isOnGithub, repoNameFor, shortNameFor, Linked, Project, ProjectRepo, SoftwareSystem, ShallowSystem, Person, ProjectMember, ProjectsFile
import { sameFolder } from '../machine/index.js' // codegraph: wire tells whether two folders are the same
import { shortNameOf, type Person, type Project, type ProjectMember, type ProjectsFile, type ProjectRepo, type ShallowSystem, type SoftwareSystem } from './schema.js'
import { newId, read, useFolder, write } from './store.js'

export { useFolder }
export type { Linked, Person, Project, ProjectRepo, ProjectMember, ShallowSystem, SoftwareSystem, ProjectsFile } from './schema.js'

export const listProjects = (): Project[] => read().projects

/** The project with this id, if this computer has it. */
export const findProject = (id: string): Project | undefined => listProjects().find((p) => p.id === id)

/** The short name a new project of this name would get: from its name, with
 *  a number on the end when another project has it already. */
const freeShortName = (file: ProjectsFile, name: string): string => {
  const taken = new Set(file.projects.map((p) => p.shortName))
  const wanted = shortNameOf(name)
  let short = wanted
  for (let n = 2; taken.has(short); n++) short = `${wanted}-${n}`
  return short
}

/** The short name a project made now with this name would get. */
export const shortNameFor = (name: string): string => freeShortName(read(), name.trim() || 'Untitled project')

/** Makes a project, with the short name it is given or one from its name,
 *  never one another project already has. */
export const addProject = (name: string, shortName = ''): Project => {
  const file = read()
  const named = name.trim() || 'Untitled project'
  const short = freeShortName(file, shortName || named)
  const project: Project = {
    id: newId(),
    name: named,
    shortName: short,
    createdAt: new Date().toISOString(),
    systems: [],
    shallow: [],
    people: [],
  }
  file.projects.push(project)
  write(file)
  return project
}

/** Puts a project on this computer exactly as given: new, or replacing the one
 *  with its id. */
/** Makes a project one that lives online too, with this member as its owner and
 *  only member. A project already online stays as it is. */
export const putOnline = (projectId: string, owner: Omit<ProjectMember, 'role'>): void => {
  const project = findProject(projectId)
  if (!project || project.online) return
  keepProject({ ...project, online: true, ownerId: owner.id, members: [{ ...owner, role: 'owner' }] })
}

export const keepProject = (project: Project): void => {
  const file = read()
  const at = file.projects.findIndex((p) => p.id === project.id)
  if (at >= 0) file.projects[at] = project
  else file.projects.push(project)
  write(file)
}

export const removeProject = (id: string): void => {
  const file = read()
  file.projects = file.projects.filter((p) => p.id !== id)
  write(file)
}

export const renameProject = (id: string, name: string): void => {
  const file = read()
  const project = file.projects.find((p) => p.id === id)
  if (!project) throw new Error('no project with that id')
  project.name = name.trim() || project.name
  write(file)
}

export const addSoftwareSystem = (
  projectId: string,
  system: Omit<SoftwareSystem, 'id'>,
): SoftwareSystem => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) throw new Error('no project with that id')
  const already = project.systems.find(
    (c) => (system.path && c.path && sameFolder(c.path, system.path)) || (system.remote && c.remote === system.remote),
  )
  if (already) {
    // A member with no working copy of a repo on the project has just linked one.
    if (system.path && !already.path) {
      already.path = system.path
      write(file)
    }
    return already
  }
  const added: SoftwareSystem = { id: newId(), ...system }
  project.systems.push(added)
  write(file)
  return added
}

/** Says where a repo on the project sits on this computer, or, given '',
 *  that it has no working copy here. Only this computer's: a path never goes
 *  online. False when the project has no such repo. */
export const placeWorkingCopy = (projectId: string, systemId: string, path: string): boolean => {
  const file = read()
  const system = file.projects.find((p) => p.id === projectId)?.systems.find((s) => s.id === systemId)
  if (!system) return false
  system.path = path
  write(file)
  return true
}

export const removeSoftwareSystem = (projectId: string, systemId: string): void => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) return
  project.systems = project.systems.filter((c) => c.id !== systemId)
  write(file)
}

/** Remembers the branch a software system's map opens on. */
export const chooseBranch = (projectId: string, systemId: string, branch: string): void => {
  const file = read()
  const system = file.projects.find((p) => p.id === projectId)?.systems.find((s) => s.id === systemId)
  if (!system || system.branch === branch) return
  system.branch = branch
  write(file)
}

/** Every GitHub repo this computer already has in a project, as owner/name. */
export const knownRemotes = (): string[] =>
  read()
    .projects.flatMap((p) => p.systems)
    .map((c) => c.remote)
    .filter((r) => r.length > 0)

/** Records a shallow software system a person agreed to, or, given one that
 *  is already there, another name the code calls it by. */
export const addShallowSystem = (projectId: string, name: string, sameAs = ''): ShallowSystem => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) throw new Error('no project with that id')
  const known = project.shallow.find((s) => s.id === sameAs || s.answersTo.includes(name))
  if (known) {
    if (!known.answersTo.includes(name)) known.answersTo.push(name)
    write(file)
    return known
  }
  const added: ShallowSystem = { id: newId(), name, answersTo: [name] }
  project.shallow.push(added)
  write(file)
  return added
}

/** A shallow software system a person put on the map themselves: always a new
 *  one, even beside another of the same name. It answers to its name, so the
 *  code reaches it once it is called what the code calls it. */
export const newShallowSystem = (projectId: string, name: string): ShallowSystem => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) throw new Error('no project with that id')
  const added: ShallowSystem = { id: newId(), name: name.trim() || 'Software system', answersTo: [] }
  project.shallow.push(added)
  write(file)
  return added
}

/** Draws someone who uses the project's software. */
export const addPerson = (projectId: string, name: string): Person => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) throw new Error('no project with that id')
  const added: Person = { id: newId(), name: name.trim() || 'Person' }
  project.people.push(added)
  write(file)
  return added
}

/** Renames a person or a shallow software system. A shallow one keeps every
 *  name the code already calls it by. A blank name changes nothing. */
export const renameDrawn = (projectId: string, id: string, name: string): void => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  const drawn = project?.people.find((p) => p.id === id) ?? project?.shallow.find((s) => s.id === id)
  if (!drawn || !name.trim() || drawn.name === name.trim()) return
  drawn.name = name.trim()
  write(file)
}

/** Takes a person or a shallow software system off the project. A software
 *  system with a repo is not one of these, and stays. */
export const removeDrawn = (projectId: string, id: string): boolean => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) return false
  const before = project.people.length + project.shallow.length
  project.people = project.people.filter((p) => p.id !== id)
  project.shallow = project.shallow.filter((s) => s.id !== id)
  if (project.people.length + project.shallow.length === before) return false
  write(file)
  return true
}

/** Remembers a project's project repo: where its working copy is, and its
 *  GitHub copy once it has one. False when there is no such project. */
export const keepProjectRepo = (projectId: string, repo: ProjectRepo): boolean => {
  const file = read()
  const project = file.projects.find((p) => p.id === projectId)
  if (!project) return false
  project.projectRepo = repo
  write(file)
  return true
}

/** The name a project's repo on GitHub is given unless the person picks
 *  another: its short name and `-project` (ADR 0045). */
export const repoNameFor = (shortName: string): string => `${shortName}-project`

/** Whether a project's project repo has reached its GitHub copy: made there
 *  and its history pushed. Not so for one on this computer only, nor for one
 *  GitHub made whose first push failed. */
export const isOnGithub = (project: Project): boolean => Boolean(project.projectRepo?.remote && project.projectRepo.pushed)

/** Takes in the project repos GitHub lists for the person, so the list shows
 *  them, and shows them offline too. One this computer has is matched by its
 *  id, so a repo renamed or moved on GitHub is still the same project, and its
 *  name is read again from its root config, which is the truth (ADR 0049):
 *  GitHub's, or this computer's where it has a working copy.
 *  One it lacks is added, with no working copy here yet. */
export const takeProjectRepos = (found: { id: string; name: string; shortName: string; remote: string }[]): void => {
  const file = read()
  let changed = false
  for (const one of found) {
    const known = file.projects.find((p) => p.id === one.id)
    if (!known) {
      file.projects.push({
        id: one.id,
        name: one.name,
        shortName: one.shortName,
        createdAt: new Date().toISOString(),
        systems: [],
        shallow: [],
        people: [],
        projectRepo: { path: '', remote: one.remote, pushed: true },
      })
      changed = true
      continue
    }
    const repo = known.projectRepo ?? { path: '', remote: '', pushed: true }
    // With a working copy here, its own root config is ahead of GitHub's until
    // it is pushed, so a rename made here is not undone.
    const named = repo.path ? { name: known.name, shortName: known.shortName } : { name: one.name, shortName: one.shortName }
    if (known.name === named.name && known.shortName === named.shortName && repo.remote === one.remote && repo.pushed) continue
    Object.assign(known, named)
    known.projectRepo = { ...repo, remote: one.remote, pushed: true }
    changed = true
  }
  if (changed) write(file)
}
