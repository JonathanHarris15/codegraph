// codegraph: module repo

/** One software system on a project, as the project repo's root config lists
 *  it: an id of its own, and its GitHub copy as owner/name (ADR 0049). */
export type ConfigSystem = { id: string; remote: string }

/** What a project repo's root config says about its project. It sits under a
 *  key of its own, `project`, so a project repo is never read as a code repo
 *  serving projects (ADR 0049). It is the truth for the project's name. */
export type ProjectConfig = {
  /** The project's own id, the same on every member's computer, so the project
   *  is still itself when its repo is renamed or moved on GitHub. */
  id: string
  name: string
  shortName: string
  systems: ConfigSystem[]
}

/** The project a root config names, or null when the text is not a project
 *  repo's config. */
export const readProjectConfig = (text: string): ProjectConfig | null => {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  const project = (raw as { project?: unknown } | null)?.project as Record<string, unknown> | undefined
  if (!project || typeof project !== 'object') return null
  const { id, name, shortName, systems } = project
  if (typeof id !== 'string' || !id.trim()) return null
  if (typeof name !== 'string' || !name.trim() || typeof shortName !== 'string' || !shortName.trim()) return null
  const listed = Array.isArray(systems) ? systems : []
  return {
    id,
    name,
    shortName,
    systems: listed.flatMap((s) => {
      const one = (s ?? {}) as Record<string, unknown>
      return typeof one['id'] === 'string' && typeof one['remote'] === 'string' ? [{ id: one['id'], remote: one['remote'] }] : []
    }),
  }
}

/** A root config as written into the project repo. */
export const writeProjectConfig = (config: ProjectConfig): string => `${JSON.stringify({ project: config }, null, 2)}\n`

/** The file a project repo keeps its root config in. */
export const ROOT_CONFIG = 'codegraph.config.json'

/** The software system a code repo is, found by its GitHub address in a
 *  project repo's root config: a code repo never names its own system (ADR
 *  0049). Null when the config lists none at that address. */
export const systemOfRepo = (config: ProjectConfig | null, remote: string): ConfigSystem | null =>
  config?.systems.find((s) => remote.length > 0 && s.remote.toLowerCase() === remote.toLowerCase()) ?? null
