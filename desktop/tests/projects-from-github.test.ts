// codegraph: test feature list-projects
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../src/features/create-project.js'
import { listProjects } from '../src/features/list-projects.js'
import { renameProject } from '../src/features/rename-project.js'
import { forgetGithubAnswer } from '../src/modules/project-repo/index.js'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { aComputer, closeYard, openYard, type Yard } from './yard.js'

let yard: Yard
let github: FakeGithub
let jonos: ReturnType<typeof aComputer>
let bens: ReturnType<typeof aComputer>
const jono = { id: '1', login: 'jono', name: 'Jono', avatar: '' }
const ben = { id: '2', login: 'ben', name: 'Ben', avatar: '' }

beforeEach(() => {
  yard = openYard('projects-from-github')
  github = aFakeGithub(yard.path)
  github.open(yard.home)
  jonos = aComputer(yard, 'jono', github.hub)
  bens = aComputer(yard, 'ben', github.hub)
  jonos.be(jono)
  forgetGithubAnswer()
})

afterEach(() => {
  vi.unstubAllGlobals()
  closeYard(yard)
})

const billingOnGithub = async (): Promise<string> => {
  const { id } = await createProject('Billing', '', {})
  github.letRead('jono/billing-project', 'ben')
  return id
}

describe('the project list, read from GitHub', () => {
  it('shows a project repo to someone who can read it, without adding them in codegraph', async () => {
    const id = await billingOnGithub()
    bens.be(ben)
    const shown = await listProjects(true)
    expect(shown.map((p) => [p.id, p.name, p.shortName])).toEqual([[id, 'Billing', 'billing']])
  })

  it('leaves out a repo with the topic but no valid root config', async () => {
    github.aRepo('ben/looks-like-one', { 'README.md': 'hi' }, { topics: ['codegraph-project'] })
    bens.be(ben)
    expect(await listProjects(true)).toEqual([])
  })

  it('keeps the project’s name when the repo is renamed on GitHub', async () => {
    const id = await billingOnGithub()
    bens.be(ben)
    await listProjects(true)
    github.rename('jono/billing-project', 'money')
    const shown = await listProjects(true)
    expect(shown.map((p) => [p.id, p.name])).toEqual([[id, 'Billing']])
  })

  it('still shows the projects GitHub last listed when GitHub cannot be reached', async () => {
    await billingOnGithub()
    bens.be(ben)
    await listProjects(true)
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))))
    expect((await listProjects(true)).map((p) => p.name)).toEqual(['Billing'])
  })

  it('shows a project only on this computer beside the ones on GitHub', async () => {
    await billingOnGithub()
    await createProject('Scratch')
    expect((await listProjects(true)).map((p) => p.name).sort()).toEqual(['Billing', 'Scratch'])
  })

  it('stops showing a project repo the person can no longer read', async () => {
    await billingOnGithub()
    bens.be(ben)
    await listProjects(true)
    github.repo('jono/billing-project')?.readers.splice(0)
    expect(await listProjects(true)).toEqual([])
  })

  it('keeps a rename made in codegraph, which its root config here now says', async () => {
    const id = await billingOnGithub()
    await listProjects(true)
    expect(await renameProject(id, 'Payments')).toEqual({ ok: true })
    expect((await listProjects(true)).map((p) => p.name)).toEqual(['Payments'])
  })

  it('hides nothing when GitHub was not read to the end', async () => {
    await billingOnGithub()
    bens.be(ben)
    await listProjects(true)
    github.repo('jono/billing-project')?.readers.splice(0)
    github.lotsOfRepos('ben', 1000)
    expect((await listProjects(true)).map((p) => p.name)).toEqual(['Billing'])
  })
})
