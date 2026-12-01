// codegraph: test module reader
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkRepo } from '../src/modules/reader/index.js'

/** The repo this app lives in, set up for codegraph like any other. */
const ROOT = join(__dirname, '..', '..')

describe('this repo, held to its own tags', () => {
  it('has nothing the check would tell an agent to fix', async () => {
    const found = await checkRepo(ROOT)
    const left = found.filter((m) => !m.onPurpose).map((m) => `${m.file}${m.line ? `:${m.line}` : ''}  ${m.says}`)
    expect(left).toEqual([])
  }, 60_000)
})
