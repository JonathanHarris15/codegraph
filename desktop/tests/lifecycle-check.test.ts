// codegraph: test module reader
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkRepo, type Mismatch } from '../src/modules/reader/index.js'
import { aWardrobeRepo, closeYard, GARMENT_TERM, openYard, writeInto, type Yard } from './yard.js'

/** The check holds the code to each entity's lifecycle (ADR 0043). A move
 *  written in the lifecycle and not yet tagged is not built, not a fault. */
let yard: Yard
let repo = ''
const TERM = 'codegraph/terms/garment.md'
const GARMENTS = 'functions/garments.ts'
let garments = ''

beforeAll(() => {
  yard = openYard('lifecycle-check')
  repo = aWardrobeRepo(yard)
  garments = readFileSync(join(repo, GARMENTS), 'utf8')
})

afterAll(() => closeYard(yard))

/** Checks the repo with some files changed or added, then puts them back. */
const checkWith = async (files: Record<string, string>): Promise<Mismatch[]> => {
  const before = Object.fromEntries(Object.keys(files).map((f) => [f, existsSync(join(repo, f)) ? readFileSync(join(repo, f), 'utf8') : null]))
  writeInto(repo, files)
  try {
    return await checkRepo(repo)
  } finally {
    for (const [f, text] of Object.entries(before)) text === null ? rmSync(join(repo, f)) : writeFileSync(join(repo, f), text)
  }
}
const lifecycleWith = (change: (term: string) => string): Promise<Mismatch[]> => checkWith({ [TERM]: change(GARMENT_TERM) })

describe('holding the code to a lifecycle', () => {
  it('says when nothing moves a record into a status, and lets a move not yet built be', async () => {
    const found = await checkRepo(repo)
    expect(found).toContainEqual({ file: TERM, line: 1, says: 'Nothing moves a garment into merged. Add the move that does, or take the status away.' })
    expect(found.filter((m) => m.says.includes('sendBackToTagging'))).toEqual([])
  })

  it('says when a move is tagged outside the module that keeps the store', async () => {
    const found = await checkWith({
      'functions/tagging.ts': [
        '// codegraph: feature tagging uses garments-manager',
        "import { markFailed, saveTags } from './garments' // codegraph: wire saves the tags, or marks it failed",
        '// codegraph: move tag tagging -> staged',
        'export const tag = () => saveTags() ?? markFailed()',
        '',
      ].join('\n'),
    })
    expect(found).toContainEqual({
      file: 'functions/tagging.ts',
      line: 3,
      says: 'The move tag is tagged in feature tagging; a move is written in a module that keeps an entity, like garments-manager.',
    })
  })

  it("says when a move tag is not in the lifecycle, or goes from or to other statuses than it says", async () => {
    const found = await checkWith({
      [GARMENTS]: garments.replace('// codegraph: move saveCutout cutting -> tagging', '// codegraph: move saveCutout cutting -> staged') + '// codegraph: move archive staged -> archived\nexport const archive = () => null\n',
    })
    expect(found).toContainEqual({ file: GARMENTS, line: 7, says: 'The move saveCutout is tagged cutting -> staged; the lifecycle of Garment says cutting -> tagging.' })
    expect(found).toContainEqual({ file: GARMENTS, line: 15, says: 'The move archive is not in the lifecycle of Garment. Add it to the term, or take the tag away.' })
  })

  it('says when a move is tagged twice', async () => {
    const found = await checkWith({ [GARMENTS]: garments + '// codegraph: move saveTags tagging -> staged\nexport const saveTagsAgain = () => null\n' })
    expect(found).toContainEqual({ file: GARMENTS, line: 15, says: 'The move saveTags is tagged twice; it is one function, tagged once.' })
  })

  it('says when a move goes from or to a status the lifecycle does not have, or to new', async () => {
    const found = await lifecycleWith((t) => t.replace('    saveTags: tagging -> staged', '    saveTags: tagging -> sold\n    unmake: staged -> new'))
    expect(found).toContainEqual({ file: TERM, line: 1, says: "Garment's move saveTags goes to sold, which is not one of its statuses." })
    expect(found).toContainEqual({ file: TERM, line: 1, says: "Garment's move unmake goes to new, which stands for a garment not yet made; nothing moves back to it." })
  })

  it('says when nothing moves a record out of a status that is not an end, and when an end is left', async () => {
    const found = await lifecycleWith((t) =>
      t.replace('    merged: The duplicate check has looked at it.', '    merged: The duplicate check has looked at it.\n    lost: Nobody can find it.').replace('  ends: [merged]', '  ends: [merged, failed]').replace('    saveTags: tagging -> staged', '    saveTags: tagging -> staged\n    lose: staged -> lost'),
    )
    expect(found).toContainEqual({ file: TERM, line: 1, says: 'Nothing moves a garment out of lost, and it is not an end. Add the move out, or mark it an end.' })
    expect(found).toContainEqual({ file: TERM, line: 1, says: 'failed is an end, but sendBackToTagging moves a garment out of it.' })
  })

  it("holds the field to the store's shape: one it has, allowing the statuses the lifecycle has", async () => {
    const schema = JSON.stringify({
      type: 'object',
      additionalProperties: false,
      required: ['status'],
      properties: { status: { enum: ['cutting', 'tagging', 'failed', 'staged', 'archived'] } },
    })
    const tagged = garments.replace('// codegraph: store garments in db', '// codegraph: store garments in db from garments.schema.json')
    const found = await checkWith({ [GARMENTS]: tagged, 'functions/garments.schema.json': schema })
    expect(found).toContainEqual({ file: TERM, line: 1, says: 'The field status of garments allows archived, which the lifecycle of Garment has no status for.' })
    expect(found).toContainEqual({ file: TERM, line: 1, says: 'The lifecycle of Garment has the status merged, which the field status of garments does not allow.' })

    const elsewhere = await checkWith({ [GARMENTS]: tagged, 'functions/garments.schema.json': schema, [TERM]: GARMENT_TERM.replace('  field: status', '  field: state') })
    expect(elsewhere).toContainEqual({ file: TERM, line: 1, says: "Garment's status is held in state, which the store garments does not have." })
  })
})
