// codegraph: test ui projects
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { openTheApp } from './yard.js'

/** The new-project sheet, signed in, in the built app: the app's own Node,
 *  which is not the tests', against a GitHub of our own it reaches over http. */
const PATIENCE = 15_000

let yard = ''
let home = ''
let github: FakeGithub
let stop: () => void
let app: ElectronApplication
let page: Page

beforeAll(async () => {
  yard = mkdtempSync(join(tmpdir(), 'codegraph-sheet-'))
  home = join(yard, 'home')
  mkdirSync(home)
  github = aFakeGithub(yard, [{ login: 'acme', members: ['mara'] }])
  github.aRepo('acme/taken-project', { 'README.md': 'Something else.\n' })
  const served = await github.serve()
  stop = served.close
  app = await openTheApp(home, { CODEGRAPH_GITHUB_HOST: github.hub, CODEGRAPH_GITHUB_API: served.api, CODEGRAPH_GITHUB_CLIENT_ID: '' })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: 'GitHub', exact: true }).click()
  const window = page.getByRole('dialog', { name: 'GitHub' })
  await window.getByLabel('GitHub personal access token').fill('token-of-mara')
  await window.getByRole('button', { name: 'Sign in' }).click()
  await window.getByText('Signed in as mara').waitFor({ state: 'visible', timeout: PATIENCE })
  await window.getByRole('button', { name: 'Close' }).click()
}, 60_000)

afterAll(async () => {
  await app?.close()
  stop?.()
  rmSync(yard, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

describe('the new-project sheet in the real app, signed in', () => {
  const sheet = () => page.getByRole('dialog', { name: 'New project' })

  it('says why GitHub refused a taken repo name, and leaves nothing behind', async () => {
    await page.getByRole('button', { name: 'New project' }).first().click()
    await sheet().getByLabel('What is it called?').fill('Taken')
    await expect.poll(() => sheet().getByLabel('Repo name').inputValue(), { timeout: PATIENCE }).toBe('taken-project')
    await sheet().getByRole('button', { name: 'Make it', exact: true }).click()

    const refusal = sheet().getByRole('alert')
    await refusal.waitFor({ state: 'visible', timeout: PATIENCE })
    expect(await refusal.textContent()).toContain('There is already a repo called taken-project')
    // The half-made project repo is gone: git's read-only files and all.
    const repos = join(home, 'project-repos')
    expect(existsSync(repos) ? readdirSync(repos) : []).toEqual([])
  })

  it('makes the repo in the organisation once the name is free', async () => {
    await sheet().getByLabel('Repo name').fill('free-project')
    await sheet().getByRole('button', { name: 'Make it', exact: true }).click()
    await page.getByRole('button', { name: 'Open Taken' }).waitFor({ state: 'visible', timeout: PATIENCE })
    expect(github.repo('acme/free-project')?.topics).toContain('codegraph-project')
    expect(github.commits('acme/free-project')).toHaveLength(1)
  })
})
