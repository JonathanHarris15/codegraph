// codegraph: test feature create-project
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../src/features/create-project.js'
import { putProjectOnGithub } from '../src/features/put-project-on-github.js'
import { saveToken, useFolder as useGithubFolder } from '../src/modules/github/index.js'
import { findProject, listProjects, useFolder as useProjectsFolder } from '../src/modules/projects/index.js'
import { readProjectConfig } from '../src/modules/repo/index.js'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { closeYard, git, openYard, type Yard } from './yard.js'

let yard: Yard
let github: FakeGithub

beforeEach(() => {
  yard = openYard('create-project')
  useProjectsFolder(yard.home)
  useGithubFolder(yard.home)
  github = aFakeGithub(yard.path, [
    { login: 'acme', members: ['jono'] },
    { login: 'careful', members: ['jono'], approved: false },
  ])
  github.open(yard.home)
})

afterEach(() => {
  vi.unstubAllGlobals()
  closeYard(yard)
})

const signIn = (): void => saveToken('token-of-jono')
const projectRepos = (): string[] => {
  const folder = join(yard.home, 'project-repos')
  return existsSync(folder) ? readdirSync(folder) : []
}
const posts = (): number => github.calls.filter((c) => c.method === 'POST').length

describe('making a project on this computer', () => {
  it('makes a project repo here with the layout, a root config and a first commit, and nothing on GitHub', async () => {
    const { id } = await createProject('Billing')
    const repo = findProject(id)?.projectRepo
    expect(repo).toMatchObject({ remote: '', pushed: false })
    const path = repo?.path ?? ''
    for (const folder of ['sketches', 'maps', 'codegraph/adr', 'codegraph/terms']) expect(existsSync(join(path, folder))).toBe(true)
    expect(readProjectConfig(git(path, 'show', 'HEAD:codegraph.config.json'))).toEqual({ id, name: 'Billing', shortName: 'billing', systems: [] })
    expect(git(path, 'rev-list', '--count', 'HEAD')).toBe('1')
    expect(github.calls).toEqual([])
  })

  it('asks for sign-in before putting it on GitHub, and leaves nothing behind', async () => {
    const made = await createProject('Billing', '', { repoName: 'billing-project' })
    expect(made.id).toBe('')
    expect(made.problem).toMatch(/Sign in to GitHub/)
    expect(listProjects()).toEqual([])
    expect(projectRepos()).toEqual([])
  })
})

describe('making a project signed in', () => {
  it('makes a private GitHub repo with the topic, named <short name>-project, holding the first commit', async () => {
    signIn()
    const { id, problem } = await createProject('Billing', '', {})
    expect(problem).toBeUndefined()
    expect(github.repo('jono/billing-project')).toMatchObject({ private: true, topics: ['codegraph-project'] })
    expect(github.commits('jono/billing-project')).toEqual(['Start the Billing project'])
    expect(readProjectConfig(github.file('jono/billing-project', 'codegraph.config.json'))).toEqual({ id, name: 'Billing', shortName: 'billing', systems: [] })
    expect(findProject(id)?.projectRepo).toMatchObject({ remote: 'jono/billing-project', pushed: true })
  })

  it('makes it in the organisation and with the name the person picked', async () => {
    signIn()
    await createProject('Billing', '', { organisation: 'acme', repoName: 'team-billing' })
    expect(github.has('acme/team-billing')).toBe(true)
  })

  it('says why when the name is taken, and leaves no project or repo behind', async () => {
    signIn()
    github.aRepo('jono/billing-project', { 'a.txt': 'a' })
    const made = await createProject('Billing', '', {})
    expect(made.id).toBe('')
    expect(made.problem).toMatch(/already a repo called billing-project/)
    expect(listProjects()).toEqual([])
    expect(projectRepos()).toEqual([])
  })

  it('says why when the organisation has not approved codegraph, and leaves nothing behind', async () => {
    signIn()
    const made = await createProject('Billing', '', { organisation: 'careful' })
    expect(made.problem).toMatch(/careful has not approved codegraph/)
    expect(listProjects()).toEqual([])
    expect(github.has('careful/billing-project')).toBe(false)
  })

  it('keeps the project here and the repo it made when the first push fails, and pushes into that repo on the next try', async () => {
    signIn()
    github.failPushesTo('jono/billing-project')
    const made = await createProject('Billing', '', {})
    expect(made.problem).toMatch(/try putting it online again/)
    expect(findProject(made.id)?.projectRepo).toMatchObject({ remote: 'jono/billing-project', pushed: false })
    expect(github.commits('jono/billing-project')).toEqual([])

    github.failPushesTo('jono/billing-project', false)
    expect(await putProjectOnGithub(made.id, {})).toEqual({ ok: true })
    expect(posts()).toBe(1)
    expect(github.commits('jono/billing-project')).toEqual(['Start the Billing project'])
    expect(findProject(made.id)?.projectRepo).toMatchObject({ remote: 'jono/billing-project', pushed: true })
  })

  it('keeps the repo it made when GitHub will not mark it, and finishes it on the next try', async () => {
    signIn()
    github.refuse('PUT', '/repos/jono/billing-project/topics', 500, 'Server Error')
    const made = await createProject('Billing', '', {})
    expect(made.problem).toMatch(/try putting it online again/)
    expect(findProject(made.id)?.projectRepo).toMatchObject({ remote: 'jono/billing-project', pushed: false })

    github.stopRefusing()
    expect(await putProjectOnGithub(made.id, {})).toEqual({ ok: true })
    expect(posts()).toBe(1)
    expect(github.repo('jono/billing-project')?.topics).toEqual(['codegraph-project'])
    expect(github.commits('jono/billing-project')).toEqual(['Start the Billing project'])
  })
})
