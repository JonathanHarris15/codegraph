// codegraph: tooling
// A setup is named for the release that brought it (ADR 0044).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SETUP } from '../src/modules/instructions/index.js'
import { olderVersion } from '../src/modules/machine/index.js'

describe('the setup version', () => {
  it('names a release: never newer than the next version of this app', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
    const [major, minor] = version.split('.').map(Number)
    expect(olderVersion(`${major}.${minor! + 1}.0`, SETUP)).toBe(false)
  })

  it('is the setup codegraph and its own config were set up by', () => {
    const config = JSON.parse(readFileSync('../codegraph.config.json', 'utf8')) as { setup: string }
    expect(config.setup).toBe(SETUP)
  })
})
