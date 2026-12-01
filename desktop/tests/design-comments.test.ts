// codegraph: test module reader
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkRepo, type Mismatch } from '../src/modules/reader/index.js'
import { aMappedRepo, closeYard, openYard, type Yard } from './yard.js'

let yard: Yard
let repo = ''

beforeAll(() => {
  yard = openYard('design-comments')
  repo = aMappedRepo(yard)
  const files: Record<string, string> = {
    'DESIGN.md': ['---', 'name: Daylight', 'colors:', '  paper: "#ffffff"', '---', ''].join('\n'),
    'app/theme.css': ['/* codegraph: module design-system */', '/* codegraph: theme */', ':root {', '  --colors-paper: #fff;', '}', ''].join('\n'),
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
})

afterAll(() => closeYard(yard))

const checkWith = async (path: string, text: string): Promise<Mismatch[]> => {
  writeFileSync(join(repo, path), text)
  try {
    return await checkRepo(repo)
  } finally {
    rmSync(join(repo, path))
  }
}

describe('colours in comments (ADR 0024)', () => {
  it('reads no colour in a comment that runs over several lines', async () => {
    const found = await checkWith(
      'app/pages/styled.tsx',
      ['// codegraph: page styled at /styled', '/** Two ways to write white:', ' *  #FFF and #ffffff, or rgb() */', "export const Styled = () => 'var(--colors-paper)'", ''].join('\n'),
    )
    expect(found).toEqual([])
  })

  it('still reads a colour written after such a comment ends', async () => {
    const found = await checkWith(
      'app/pages/styled.tsx',
      ['// codegraph: page styled at /styled', '/* a note', '   over two lines */ export const Styled = () => "#ffffff"', ''].join('\n'),
    )
    expect(found.map((m) => m.line)).toEqual([3])
  })
})
