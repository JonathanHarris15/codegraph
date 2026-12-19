// codegraph: test feature link-software-system
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../src/features/create-project.js'
import { linkSoftwareSystem } from '../src/features/link-software-system.js'
import { unlinkSoftwareSystem } from '../src/features/unlink-software-system.js'
import { useFolder as useGithubFolder } from '../src/modules/github/index.js'
import { findProject, useFolder as useProjectsFolder } from '../src/modules/projects/index.js'
import { readProjectConfig, systemOfRepo } from '../src/modules/repo/index.js'
import { aSoftwareSystem, closeYard, git, openYard, type Yard } from './yard.js'

let yard: Yard
let id = ''

beforeEach(async () => {
  yard = openYard('project-repo-systems')
  useProjectsFolder(yard.home)
  useGithubFolder(yard.home)
  id = (await createProject('Billing')).id
})

afterEach(() => closeYard(yard))

const config = () => readProjectConfig(git(findProject(id)?.projectRepo?.path ?? '', 'show', 'HEAD:codegraph.config.json'))

describe('the project’s software systems in its root config', () => {
  it('lists a linked system, with an id and its GitHub repo, in a commit', async () => {
    await linkSoftwareSystem(id, aSoftwareSystem(yard, 'web', { setUp: true, remote: 'acme/web' }))
    const system = findProject(id)?.systems[0]
    expect(config()?.systems).toEqual([{ id: system?.id, remote: 'acme/web' }])
    expect(git(findProject(id)?.projectRepo?.path ?? '', 'log', '-1', '--format=%s')).toBe('Link acme/web')
  })

  it('finds a code repo’s system by its GitHub address', async () => {
    await linkSoftwareSystem(id, aSoftwareSystem(yard, 'web', { setUp: true, remote: 'acme/web' }))
    const found = systemOfRepo(config(), 'ACME/Web')
    expect(found?.id).toBe(findProject(id)?.systems[0]?.id)
    expect(systemOfRepo(config(), 'acme/other')).toBeNull()
  })

  it('takes an unlinked system out', async () => {
    await linkSoftwareSystem(id, aSoftwareSystem(yard, 'web', { setUp: true, remote: 'acme/web' }))
    const systemId = findProject(id)?.systems[0]?.id ?? ''
    expect((await unlinkSoftwareSystem(id, systemId)).ok).toBe(true)
    expect(config()?.systems).toEqual([])
  })

  it('leaves out a repo with no GitHub copy, which has no address to find it by', async () => {
    await linkSoftwareSystem(id, aSoftwareSystem(yard, 'scratch', { setUp: true }))
    expect(config()?.systems).toEqual([])
  })
})
