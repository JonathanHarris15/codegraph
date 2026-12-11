// codegraph: module repo
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { githubUrl, reachOf, withToken, type Reach } from './mirror.js'
import { readProjectConfig, ROOT_CONFIG, writeProjectConfig, type ProjectConfig } from './project-config.js'
import { git } from './run.js'

const started = promisify(execFile)

/** The folders every project repo has (ADRs 0045, 0048): its sketches, each
 *  map's notes and layout under `maps/<owner>/<repo>/<branch>/`, and the
 *  ontology map's ADRs and terms. Git keeps no empty folder, so each holds a
 *  `.gitkeep` until it has files of its own. */
const LAYOUT = ['sketches', 'maps', 'codegraph/adr', 'codegraph/terms']

/** Commits as the person when git knows who they are, and as codegraph when it
 *  does not, so a first commit never fails on a computer git was never set up on. */
const asSomeone = async (path: string): Promise<string[]> => {
  const [name, email] = await Promise.all([git(path, ['config', 'user.name']), git(path, ['config', 'user.email'])])
  return [...(name ? [] : ['-c', 'user.name=codegraph']), ...(email ? [] : ['-c', 'user.email=codegraph@localhost'])]
}

/** Makes a project repo in a new folder: codegraph's layout, a root config
 *  naming the project, and a first commit on main, holding any other files
 *  given, by their path in the repo. False when a repo is already there, or
 *  git refused; a folder git refused is not left half made. */
export const startProjectRepo = async (path: string, config: ProjectConfig, files: Record<string, string> = {}): Promise<boolean> => {
  if (!path || existsSync(join(path, '.git'))) return false
  mkdirSync(path, { recursive: true })
  await git(path, ['init', '--quiet', '--initial-branch=main'])
  for (const folder of LAYOUT) {
    mkdirSync(join(path, folder), { recursive: true })
    writeFileSync(join(path, folder, '.gitkeep'), '')
  }
  writeFileSync(join(path, ROOT_CONFIG), writeProjectConfig(config))
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(path, file, '..'), { recursive: true })
    writeFileSync(join(path, file), text)
  }
  await git(path, ['add', '-A'])
  await git(path, [...(await asSomeone(path)), 'commit', '--quiet', '-m', `Start the ${config.name} project`])
  if (await git(path, ['rev-parse', '--verify', '--quiet', 'HEAD'])) return true
  rmSync(path, { recursive: true, force: true })
  return false
}

/** Points a project repo at its copy on GitHub and pushes every branch there,
 *  its whole history, with main tracking GitHub's. Safe to try again after a
 *  failure: the remote is set, not added twice. */
export const pushProjectRepo = async (path: string, remote: string, token: string): Promise<Reach> => {
  const url = githubUrl(remote)
  const had = await git(path, ['remote', 'get-url', 'origin'])
  await git(path, had ? ['remote', 'set-url', 'origin', url] : ['remote', 'add', 'origin', url])
  try {
    await started('git', ['push', '--quiet', '--set-upstream', 'origin', '--all'], {
      cwd: path,
      env: withToken(token),
      windowsHide: true,
      timeout: 600_000,
      maxBuffer: 16 * 1024 * 1024,
    })
    return 'open'
  } catch (problem) {
    return reachOf(problem)
  }
}

/** Whether a project repo's main line has reached its GitHub copy: it tracks one. */
export const isPushed = async (path: string): Promise<boolean> =>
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
  writeFileSync(join(path, ROOT_CONFIG), changed)
  await git(path, ['add', '--', ROOT_CONFIG])
  await git(path, [...(await asSomeone(path)), 'commit', '--quiet', '-m', message, '--', ROOT_CONFIG])
  return (await git(path, ['status', '--porcelain', '--', ROOT_CONFIG])) === ''
}
