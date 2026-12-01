// codegraph: module projects
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyProjectsFile, shortNameOf, type Project, type ProjectsFile } from './schema.js'
import { keepWhole } from '../machine/index.js'
import schema from './projects.schema.json'
import { checkerFor } from '../schemas/index.js' // codegraph: wire checks each record against the store's shape before it is written

/** Holds every write to the projects file to its shape (ADR 0023). */
const check = checkerFor(schema, 'projects')

let folder = ''

/** The shell says where this computer keeps the file; tests say a temp folder. */
export const useFolder = (where: string): void => {
  folder = where
}

const file = (): string => {
  if (!folder) throw new Error('projects: no folder chosen yet')
  return join(folder, 'projects.json')
}

/** A project as an older app may have written it: before version 2 its
 *  software systems were kept under `codebases`, and it had no short name. */
type Stored = Omit<Project, 'systems' | 'shallow' | 'people' | 'shortName'> & {
  systems?: Project['systems']
  codebases?: Project['systems']
  shallow?: Project['shallow']
  people?: Project['people']
  shortName?: string
}

const upgrade = ({ codebases, systems, shallow, people, shortName, ...project }: Stored): Project => ({
  ...project,
  shortName: shortName || shortNameOf(project.name),
  systems: systems ?? codebases ?? [],
  shallow: shallow ?? [],
  people: people ?? [],
})

export const read = (): ProjectsFile => {
  try {
    const raw = JSON.parse(readFileSync(file(), 'utf8')) as { projects?: unknown }
    const projects = Array.isArray(raw.projects) ? (raw.projects as Stored[]) : []
    return { version: 2, projects: projects.map(upgrade) }
  } catch {
    return emptyProjectsFile()
  }
}

/** Written to a neighbour first, then moved over, so a crash cannot shred it. */
export const write = (projects: ProjectsFile): void => {
  const path = file()
  check(projects)
  keepWhole(path, JSON.stringify(projects, null, 2))
}

export const newId = (): string => randomUUID()
