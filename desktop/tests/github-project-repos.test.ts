// codegraph: test module github
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { codegraphRepos, GithubRefused, listRepoAccounts, makeRepo, markAsProjectRepo, projectRepos } from '../src/modules/github/index.js'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { closeYard, openYard, type Yard } from './yard.js'

let yard: Yard
let github: FakeGithub
const me = 'token-of-jono'

const billingConfig = JSON.stringify({ project: { id: 'p-billing', name: 'Billing', shortName: 'billing', systems: [] } })

beforeEach(() => {
  yard = openYard('github-project-repos')
  github = aFakeGithub(yard.path, [
    { login: 'acme', members: ['jono'] },
    { login: 'careful', members: ['jono'], approved: false },
    { login: 'tight', members: ['jono'], membersMayMake: false },
  ])
  github.open(yard.home)
})

afterEach(() => {
  vi.unstubAllGlobals()
  closeYard(yard)
})

describe('making a project repo', () => {
  it('makes a private repo in the person’s own account, and marks it with the codegraph-project topic', async () => {
    const made = await makeRepo(me, { name: 'billing-project' })
    expect(made.fullName).toBe('jono/billing-project')
    const asked = github.calls.find((c) => c.method === 'POST')
    expect(asked).toMatchObject({ path: '/user/repos', body: { name: 'billing-project', private: true } })
    expect(github.repo('jono/billing-project')?.topics).toEqual([])
    await markAsProjectRepo(me, made.fullName)
    expect(github.repo('jono/billing-project')).toMatchObject({ private: true, topics: ['codegraph-project'] })
  })

  it('makes one in an organisation', async () => {
    const made = await makeRepo(me, { name: 'billing-project', organisation: 'acme' })
    expect(made.fullName).toBe('acme/billing-project')
  })

  it('says plainly when the name is taken', async () => {
    github.aRepo('jono/billing-project', { 'a.txt': 'a' })
    await expect(makeRepo(me, { name: 'billing-project' })).rejects.toThrow(/already a repo called billing-project/)
  })

  it('says plainly when GitHub will not take the name, without blaming a repo that is not there', async () => {
    github.refuse('POST', '/user/repos', 422, 'Repository creation failed.')
    await expect(makeRepo(me, { name: 'bad name!' })).rejects.toThrow(/won’t take bad name! as a repo name/)
  })

  it('says plainly when an organisation has not approved codegraph', async () => {
    await expect(makeRepo(me, { name: 'x', organisation: 'careful' })).rejects.toThrow(GithubRefused)
    await expect(makeRepo(me, { name: 'x', organisation: 'careful' })).rejects.toThrow(/careful has not approved codegraph/)
  })

  it('says plainly when the person may not make repos in an organisation', async () => {
    await expect(makeRepo(me, { name: 'x', organisation: 'tight' })).rejects.toThrow(/can’t make repos in tight/)
  })
})

describe('the accounts a person may make a project repo in', () => {
  it('lists organisations first, then the person’s own account', async () => {
    const accounts = await listRepoAccounts(me)
    expect(accounts.map((o) => o.login)).toEqual(['acme', 'careful', 'tight', 'jono'])
    expect(accounts.at(-1)).toEqual({ login: 'jono', organisation: false, approved: true, mayMakeRepos: true })
  })

  it('marks an organisation that has not approved codegraph', async () => {
    const accounts = await listRepoAccounts(me)
    expect(accounts.find((o) => o.login === 'careful')).toMatchObject({ approved: false, mayMakeRepos: false })
    expect(accounts.find((o) => o.login === 'acme')).toMatchObject({ approved: true, mayMakeRepos: true })
  })

  it('marks an organisation where members may not make repos', async () => {
    expect((await listRepoAccounts(me)).find((o) => o.login === 'tight')).toMatchObject({ approved: true, mayMakeRepos: false })
  })
})

describe('finding project repos', () => {
  it('keeps repos with the topic and a valid root config, read from that config', async () => {
    github.aRepo('jono/billing-project', { 'codegraph.config.json': billingConfig }, { topics: ['codegraph-project'] })
    github.aRepo('jono/fake-project', { 'README.md': 'hi' }, { topics: ['codegraph-project'] })
    github.aRepo('jono/broken-project', { 'codegraph.config.json': '{ not json' }, { topics: ['codegraph-project'] })
    github.aRepo('jono/no-topic', { 'codegraph.config.json': billingConfig })

    const { found, complete } = await projectRepos(me)
    expect(complete).toBe(true)
    expect(found.map((f) => f.repo.fullName)).toEqual(['jono/billing-project'])
    expect(found[0]?.config).toEqual({ id: 'p-billing', name: 'Billing', shortName: 'billing', systems: [] })
  })

  it('never offers a project repo as a software system to link', async () => {
    github.aRepo('jono/billing-project', { 'codegraph.config.json': billingConfig }, { topics: ['codegraph-project'] })
    github.aRepo('jono/web', { 'codegraph.config.json': JSON.stringify({ projects: ['billing'], containers: {} }) })

    expect((await codegraphRepos(me)).map((r) => r.fullName)).toEqual(['jono/web'])
  })
})
