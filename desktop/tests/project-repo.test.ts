// codegraph: test module repo
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cloneWorkingCopy, projectRepoFolder, pushRepo, readProjectConfig, startRepo, useMirrors } from '../src/modules/repo/index.js'
import { closeYard, git, openYard, type Yard } from './yard.js'

let yard: Yard
let hub = ''
const billing = { id: 'p1', name: 'Billing', shortName: 'billing', systems: [] }

beforeEach(() => {
  yard = openYard('project-repo')
  hub = join(yard.path, 'github')
  mkdirSync(join(hub, 'jono'), { recursive: true })
  useMirrors(yard.home, hub)
})

afterEach(() => closeYard(yard))

const aBareRepo = (fullName: string): string => {
  const folder = join(hub, `${fullName}.git`)
  execFileSync('git', ['init', '--bare', '--quiet', '--initial-branch=main', folder])
  return folder
}

describe('a project repo on this computer', () => {
  it('lives in codegraph’s own files folder, one per project', () => {
    expect(projectRepoFolder('p1')).toBe(join(yard.home, 'project-repos', 'p1'))
  })

  it('starts with codegraph’s folder layout, a root config naming the project, and one first commit', async () => {
    const path = projectRepoFolder('p1')
    expect(await startRepo(path, { config: billing, message: 'Start the Billing project' })).toBe(true)

    for (const folder of ['sketches', 'maps', 'codegraph/adr', 'codegraph/terms']) expect(existsSync(join(path, folder))).toBe(true)
    expect(readProjectConfig(git(path, 'show', 'HEAD:codegraph.config.json'))).toEqual(billing)
    expect(git(path, 'rev-list', '--count', 'HEAD')).toBe('1')
    expect(git(path, 'status', '--porcelain')).toBe('')
    expect(git(path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
  })

  it('will not start over a project repo already there', async () => {
    const path = projectRepoFolder('p1')
    await startRepo(path, { config: billing, message: 'Start the Billing project' })
    expect(await startRepo(path, { config: { ...billing, name: 'Other' }, message: 'Start the Other project' })).toBe(false)
    expect(git(path, 'rev-list', '--count', 'HEAD')).toBe('1')
  })
})

describe('putting a project repo on GitHub', () => {
  it('adds GitHub as its remote and pushes its whole history', async () => {
    const path = projectRepoFolder('p1')
    await startRepo(path, { config: billing, message: 'Start the Billing project' })
    writeFileSync(join(path, 'sketches', 'first.json'), '{}')
    git(path, 'add', '-A')
    git(path, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'a sketch')
    const bare = aBareRepo('jono/billing-project')

    expect(await pushRepo(path, 'jono/billing-project', 'token')).toBe('open')
    expect(git(bare, 'rev-list', '--count', 'main')).toBe('2')
    expect(git(path, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}')).toBe('origin/main')
  })

  it('says so when the push fails, and can push again later', async () => {
    const path = projectRepoFolder('p1')
    await startRepo(path, { config: billing, message: 'Start the Billing project' })
    expect(await pushRepo(path, 'jono/missing', 'token')).not.toBe('open')
    aBareRepo('jono/missing')
    expect(await pushRepo(path, 'jono/missing', 'token')).toBe('open')
  })

  it('clones an existing project repo', async () => {
    const path = projectRepoFolder('p1')
    await startRepo(path, { config: billing, message: 'Start the Billing project' })
    aBareRepo('jono/billing-project')
    await pushRepo(path, 'jono/billing-project', 'token')

    const copy = projectRepoFolder('p2')
    expect(await cloneWorkingCopy('jono/billing-project', copy, 'token')).toBe('open')
    expect(readProjectConfig(git(copy, 'show', 'HEAD:codegraph.config.json'))).toEqual(billing)
  })
})
