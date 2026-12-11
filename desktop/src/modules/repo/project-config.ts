// codegraph: module repo

/** One software system on a project, as the project repo's root config lists
 *  it: an id of its own, and its repo on GitHub as owner/name (ADR 0049). */
export type ConfigSystem = { id: string; repo: string }

/** What a project repo's root config says about its project. It sits under a
 *  key of its own, `project`, so a project repo is never read as a code repo
 *  serving projects (ADR 0049). It is the truth for the project's name. */
export type ProjectConfig = { name: string; shortName: string; systems: ConfigSystem[] }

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
  const { name, shortName, systems } = project
  if (typeof name !== 'string' || !name.trim() || typeof shortName !== 'string' || !shortName.trim()) return null
  const listed = Array.isArray(systems) ? systems : []
  return {
    name,
    shortName,
    systems: listed.flatMap((s) => {
      const { id, repo } = (s ?? {}) as Record<string, unknown>
      return typeof id === 'string' && typeof repo === 'string' ? [{ id, repo }] : []
    }),
  }
}

/** A root config as written into the project repo. */
export const writeProjectConfig = (config: ProjectConfig): string => `${JSON.stringify({ project: config }, null, 2)}\n`

/** The file a project repo keeps its root config in. */
export const ROOT_CONFIG = 'codegraph.config.json'
