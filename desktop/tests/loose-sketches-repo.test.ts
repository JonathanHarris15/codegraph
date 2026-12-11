// codegraph: test feature start-sketch
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startSketch } from '../src/features/start-sketch.js'
import { forgetToken } from '../src/modules/github/index.js'
import { LOOSE } from '../src/modules/sketches/index.js'
import { aFakeGithub, type FakeGithub } from './fake-github.js'
import { aComputer, closeYard, openYard, type Yard } from './yard.js'

let yard: Yard
let github: FakeGithub
let computer: ReturnType<typeof aComputer>
const jono = { id: '1', login: 'jono', name: 'Jono', avatar: '' }

beforeEach(() => {
  yard = openYard('loose-sketches-repo')
  github = aFakeGithub(yard.path)
  github.open(yard.home)
  computer = aComputer(yard, 'jono', github.hub)
  computer.be(jono)
})

afterEach(() => {
  vi.unstubAllGlobals()
  closeYard(yard)
})

/** Keeping a loose sketch in the repo follows its start, as going online does. */
const keptOnGithub = (count = 1): Promise<void> => vi.waitFor(() => expect(github.commits('jono/codegraph-sketches')).toHaveLength(count), { timeout: 10_000 })

describe('a member’s loose sketches repo', () => {
  it('is made private the first time they keep a loose sketch, holding it in its first commit', async () => {
    const sketch = await startSketch(LOOSE, 'Idea')
    await keptOnGithub()
    expect(github.repo('jono/codegraph-sketches')).toMatchObject({ private: true })
    expect(JSON.parse(github.file('jono/codegraph-sketches', `sketches/${sketch.id}.json`))).toMatchObject({ id: sketch.id, name: 'Idea' })
    expect(github.files('jono/codegraph-sketches')).toEqual(expect.arrayContaining(['maps/.gitkeep', 'codegraph/adr/.gitkeep', 'codegraph/terms/.gitkeep']))
  })

  it('is made once', async () => {
    await startSketch(LOOSE, 'Idea')
    await startSketch(LOOSE, 'Another')
    await keptOnGithub()
    await new Promise((done) => setTimeout(done, 300))
    expect(github.calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('is never listed as a project', async () => {
    await startSketch(LOOSE, 'Idea')
    await keptOnGithub()
    expect(github.repo('jono/codegraph-sketches')?.topics).toEqual([])
  })

  it('made already from another computer, takes the sketch in a commit of its own', async () => {
    github.aRepo('jono/codegraph-sketches', { 'sketches/old.json': '{}' })
    const sketch = await startSketch(LOOSE, 'Idea')
    await keptOnGithub(2)
    expect(github.calls.filter((c) => c.method === 'POST')).toEqual([])
    expect(github.files('jono/codegraph-sketches')).toEqual(expect.arrayContaining(['sketches/old.json', `sketches/${sketch.id}.json`]))
  })

  it('is not made while signed out: loose sketches stay on this computer', async () => {
    forgetToken()
    await startSketch(LOOSE, 'Idea')
    expect(github.calls).toEqual([])
    expect(github.has('jono/codegraph-sketches')).toBe(false)
  })
})
