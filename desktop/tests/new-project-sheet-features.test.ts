// codegraph: test feature list-repo-accounts, suggest-repo-name
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listRepoAccounts } from '../src/features/list-repo-accounts.js'
import { suggestRepoName } from '../src/features/suggest-repo-name.js'
import { createProject } from '../src/features/create-project.js'
import { findProject, useFolder as useProjectsFolder } from '../src/modules/projects/index.js'
import { saveToken, useFolder as useGithubFolder } from '../src/modules/github/index.js'
import { aFakeGithub } from './fake-github.js'
import { closeYard, openYard, type Yard } from './yard.js'

let yard: Yard

beforeEach(() => {
  yard = openYard('new-project-sheet')
  useGithubFolder(yard.home)
  useProjectsFolder(yard.home)
  aFakeGithub(yard.path, [
    { login: 'acme', members: ['jono'] },
    { login: 'careful', members: ['jono'], approved: false },
  ]).open(yard.home)
})

afterEach(() => {
  vi.unstubAllGlobals()
  closeYard(yard)
})

describe('where a new project repo can go', () => {
  it('says the person is not signed in, and offers nowhere', async () => {
    expect(await listRepoAccounts()).toMatchObject({ signedIn: false, accounts: [] })
  })

  it('lists organisations first, then the person, with where to ask for approval', async () => {
    saveToken('token-of-jono')
    const places = await listRepoAccounts()
    expect(places.signedIn).toBe(true)
    expect(places.accounts.map((a) => a.login)).toEqual(['acme', 'careful', 'jono'])
    expect(places.accounts.find((a) => a.login === 'careful')).toMatchObject({ approved: false, mayMakeRepos: false })
    expect(places.askUrl).toMatch(/^https:\/\/github\.com\/settings\/connections\/applications\/.+/)
  })
})

describe('the repo name a new project is offered', () => {
  it('is its short name and -project', async () => {
    expect(await suggestRepoName('Mosaic Manager')).toBe('mosaic-manager-project')
  })

  it('follows the short name the project will really get, when its name is taken', async () => {
    const first = await createProject('Mosaic Manager')
    expect(findProject(first.id)?.shortName).toBe('mosaic-manager')
    expect(await suggestRepoName('Mosaic Manager')).toBe('mosaic-manager-2-project')
  })

  it('is empty while the project has no name', async () => {
    expect(await suggestRepoName('   ')).toBe('')
  })
})
