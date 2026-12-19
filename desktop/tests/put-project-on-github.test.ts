// codegraph: test feature put-project-on-github
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../src/features/create-project.js'
import { listProjects } from '../src/features/list-projects.js'
import { putProjectOnGithub } from '../src/features/put-project-on-github.js'
import { startSketch } from '../src/features/start-sketch.js'
import { useFolder as useAnnotationsFolder } from '../src/modules/annotations/index.js'
import { useFolder as useArrangementsFolder } from '../src/modules/arrangements/index.js'
import { openFolderCloud, useCloud } from '../src/modules/cloud/index.js'
import { saveToken, useFolder as useGithubFolder } from '../src/modules/github/index.js'
import { forgetMember, rememberMember, useFolder as useMembersFolder } from '../src/modules/members/index.js'
import { findProject, useFolder as useProjectsFolder } from '../src/modules/projects/index.js'
import { useFolder as useSketchesFolder } from '../src/modules/sketches/index.js'
import { sent, useFolder as useSyncFolder } from '../src/modules/sync/index.js'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { closeYard, git, openYard, type Yard } from './yard.js'

let yard: Yard
let github: FakeGithub
let id = ''

beforeEach(async () => {
  yard = openYard('put-project-on-github')
  useProjectsFolder(yard.home)
  useGithubFolder(yard.home)
  github = aFakeGithub(yard.path, [{ login: 'acme', members: ['jono'] }])
  github.open(yard.home)
  id = (await createProject('Billing')).id
  // Work done before signing in: a second commit in the project repo.
  const path = findProject(id)?.projectRepo?.path ?? ''
  writeFileSync(join(path, 'sketches', 'plan.json'), '{}')
  git(path, 'add', '-A')
  git(path, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Plan')
})

afterEach(() => {
  useCloud(null)
  vi.unstubAllGlobals()
  closeYard(yard)
})

describe('putting a project made on this computer online', () => {
  it('asks for sign-in first', async () => {
    expect(await putProjectOnGithub(id, {})).toMatchObject({ ok: false, problem: expect.stringMatching(/Sign in to GitHub/) })
  })

  it('makes its GitHub repo and pushes every commit it had, keeping the same project', async () => {
    saveToken('token-of-jono')
    expect(await putProjectOnGithub(id, { organisation: 'acme' })).toEqual({ ok: true })
    expect(github.commits('acme/billing-project')).toEqual(['Start the Billing project', 'Plan'])
    expect(github.repo('acme/billing-project')?.topics).toEqual(['codegraph-project'])
    expect(findProject(id)?.projectRepo).toMatchObject({ remote: 'acme/billing-project', pushed: true })
  })

  it('leaves the project as it was when GitHub refuses', async () => {
    saveToken('token-of-jono')
    github.aRepo('jono/billing-project', { 'a.txt': 'a' })
    const put = await putProjectOnGithub(id, {})
    expect(put.ok).toBe(false)
    expect(put.problem).toMatch(/already a repo called billing-project/)
    expect(findProject(id)?.projectRepo).toMatchObject({ remote: '', pushed: false })
  })

  it('makes no second repo when one is already online', async () => {
    saveToken('token-of-jono')
    await putProjectOnGithub(id, {})
    expect(await putProjectOnGithub(id, {})).toEqual({ ok: true })
    expect(github.calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('finishes a push that failed, in the repo GitHub already made', async () => {
    saveToken('token-of-jono')
    github.failPushesTo('jono/billing-project')
    expect((await putProjectOnGithub(id, {})).ok).toBe(false)
    github.failPushesTo('jono/billing-project', false)
    expect(await putProjectOnGithub(id, { organisation: 'acme', repoName: 'elsewhere' })).toEqual({ ok: true })
    expect(github.commits('jono/billing-project')).toEqual(['Start the Billing project', 'Plan'])
    expect(github.has('acme/elsewhere')).toBe(false)
  })

  it('with an online side, is its members’ online too, with everything in it', async () => {
    useMembersFolder(yard.home)
    useSketchesFolder(yard.home)
    useSyncFolder(yard.home)
    useAnnotationsFolder(yard.home)
    useArrangementsFolder(yard.home)
    await startSketch(id, 'Roadmap')
    const online = join(yard.path, 'online')
    useCloud(openFolderCloud(online))
    rememberMember({ id: '1', login: 'jono', name: 'Jono', avatar: '' })
    saveToken('token-of-jono')
    expect(await putProjectOnGithub(id, {})).toEqual({ ok: true })
    await sent()
    expect((await listProjects())[0]).toMatchObject({ id, online: true, role: 'owner', ownerId: '1' })
    const everything = (readdirSync(online, { recursive: true, withFileTypes: true }) as { name: string; parentPath: string; isFile: () => boolean }[])
      .filter((each) => each.isFile())
      .map((each) => readFileSync(join(each.parentPath, each.name), 'utf8'))
      .join('\n')
    expect(everything).toContain('Roadmap')
    forgetMember()
  })
})
