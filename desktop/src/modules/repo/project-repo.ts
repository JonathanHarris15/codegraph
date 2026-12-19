// codegraph: module repo
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { removeFolder } from './files.js'
import { filesFolder, githubUrl, gitWithToken, reachOf, type Reach } from './mirror.js'
import { readProjectConfig, ROOT_CONFIG, writeProjectConfig, type ProjectConfig } from './project-config.js'
import { git } from './run.js'

/** The folders a project repo has (ADRs 0045, 0048), and a member's loose
 *  sketches repo too (ADR 0050): sketches, each map's notes and layout under
 *  `maps/<owner>/<repo>/<branch>/`, and the ontology map's ADRs and terms. Git
 *  keeps no empty folder, so each holds a `.gitkeep` until it has files. */
const LAYOUT = ['sketches', 'maps', 'codegraph/adr', 'codegraph/terms']

/** Where codegraph keeps the working copy of one of its own repos, a project
 *  repo or a loose sketches repo, by a name of its own: in codegraph's files
 *  folder, not where the person keeps code (ADR 0026). '' until the shell says
 *  where that folder is. */
export const projectRepoFolder = (name: string): string => {
  const folder = filesFolder()
  return folder ? join(folder, 'project-repos', name) : ''
}

/** Commits as the person when git knows who they are, and as codegraph when it
 *  does not, so a commit never fails on a computer git was never set up on. */
const asSomeone = async (path: string): Promise<string[]> => {
  const [name, email] = await Promise.all([git(path, ['config', 'user.name']), git(path, ['config', 'user.email'])])
  return [...(name ? [] : ['-c', 'user.name=codegraph']), ...(email ? [] : ['-c', 'user.email=codegraph@localhost'])]
}

const writeAll = (path: string, files: Record<string, string>): void => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(path, file, '..'), { recursive: true })
    writeFileSync(join(path, file), text)
  }
}

/** What a new repo of codegraph's starts with: a root config, for a project
 *  repo; any other files, by their path in the repo; and its first commit's
 *  message. */
export type FirstCommit = { config?: ProjectConfig; files?: Record<string, string>; message: string }

/** Starts one of codegraph's own repos in a new folder, laid out as a project
 *  repo is, with everything given in a first commit on main. False when a repo
 *  is already there, or git refused; a folder git refused is not left half made. */
export const startRepo = async (path: string, first: FirstCommit): Promise<boolean> => {
  if (!path || existsSync(join(path, '.git'))) return false
  mkdirSync(path, { recursive: true })
  await git(path, ['init', '--quiet', '--initial-branch=main'])
  writeAll(path, Object.fromEntries(LAYOUT.map((folder) => [`${folder}/.gitkeep`, ''])))
  if (first.config) writeAll(path, { [ROOT_CONFIG]: writeProjectConfig(first.config) })
  writeAll(path, first.files ?? {})
  await git(path, ['add', '-A'])
  await git(path, [...(await asSomeone(path)), 'commit', '--quiet', '-m', first.message])
  if (await git(path, ['rev-parse', '--verify', '--quiet', 'HEAD'])) return true
  removeFolder(path)
  return false
}

/** Writes files into a working copy and commits them, and nothing else. False
 *  when there was nothing new or git refused. */
export const commitFiles = async (path: string, files: Record<string, string>, message: string): Promise<boolean> => {
  writeAll(path, files)
  const names = Object.keys(files)
  await git(path, ['add', '--', ...names])
  if (!(await git(path, ['diff', '--cached', '--name-only', '--', ...names]))) return false
  await git(path, [...(await asSomeone(path)), 'commit', '--quiet', '-m', message, '--', ...names])
  return (await git(path, ['status', '--porcelain', '--', ...names])) === ''
}

/** Points a working copy at its GitHub copy and pushes every branch there, its
 *  whole history, with main tracking GitHub's. Safe to try again after a
 *  failure: where it points is set, not added twice. */
export const pushRepo = async (path: string, remote: string, token: string): Promise<Reach> => {
  const url = githubUrl(remote)
  const had = await git(path, ['remote', 'get-url', 'origin'])
  await git(path, had ? ['remote', 'set-url', 'origin', url] : ['remote', 'add', 'origin', url])
  try {
    await gitWithToken(path, ['push', '--quiet', '--set-upstream', 'origin', '--all'], token)
    return 'open'
  } catch (problem) {
    return reachOf(problem)
  }
}

/** Whether a working copy's branch has reached its GitHub copy: a push set it
 *  to follow GitHub's, which only a push that got there does. */
export const tracksGithubCopy = async (path: string): Promise<boolean> =>
  (await git(path, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])) !== ''

/** Changes a project repo's root config and commits that change alone, with
 *  the message given. False when the working copy has no valid root config,
 *  the change left it as it was, or git refused. */
export const changeProjectConfig = async (path: string, change: (config: ProjectConfig) => ProjectConfig, message: string): Promise<boolean> => {
  let text = ''
  try {
    text = readFileSync(join(path, ROOT_CONFIG), 'utf8')
  } catch {
    return false
  }
  const config = readProjectConfig(text)
  if (!config) return false
  const changed = writeProjectConfig(change(config))
  if (changed === text) return false
  return commitFiles(path, { [ROOT_CONFIG]: changed }, message)
}
