// codegraph: test module reader
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { describeMap } from '../src/features/describe-map.js'
import { live, readMap, writeTerm, type Lifecycle } from '../src/modules/reader/index.js'
import { aWardrobeRepo, closeYard, GARMENT_TERM, openYard, writeInto, type Yard } from './yard.js'

let yard: Yard
let repo = ''

const LIFECYCLE: Lifecycle = {
  field: 'status',
  statuses: [
    { name: 'cutting', says: 'Its photo is being cut out.', end: false },
    { name: 'tagging', says: 'Cut out, and being described.', end: false },
    { name: 'failed', says: 'Cutting or tagging gave up on it.', end: false },
    { name: 'staged', says: 'Described, and ready to be picked for outfits.', end: false },
    { name: 'merged', says: 'The duplicate check has looked at it.', end: true },
  ],
  moves: [
    { name: 'addPhotoGarment', from: ['new'], to: ['cutting'] },
    { name: 'saveCutout', from: ['cutting'], to: ['tagging'] },
    { name: 'saveTags', from: ['tagging'], to: ['staged'] },
    { name: 'markFailed', from: ['cutting', 'tagging'], to: ['failed'] },
    { name: 'sendBackToTagging', from: ['failed', 'staged'], to: ['tagging', 'cutting'] },
  ],
}

beforeAll(() => {
  yard = openYard('entities')
  repo = aWardrobeRepo(yard)
})

afterAll(() => closeYard(yard))

describe('reading a lifecycle', () => {
  it("reads a term's lifecycle: its field, each status with its sentence, its ends, and each move's from and to", async () => {
    const map = await readMap(repo, live)
    expect(map.problems).toEqual([])
    expect(map.ontology.terms[0]!.lifecycle).toEqual(LIFECYCLE)
  })

  it('reads a term with no lifecycle as having none', async () => {
    writeInto(repo, { 'codegraph/terms/closet.md': '---\nterm: Closet\n---\nThe garments a person owns.\n' })
    const map = await readMap(repo, live)
    expect(map.ontology.terms.find((t) => t.name === 'Closet')!.lifecycle).toBeNull()
    expect(map.entities.map((e) => e.term)).toEqual(['Garment'])
  })

  it('writes a lifecycle back the way it reads it', async () => {
    const map = await readMap(repo, live)
    const garment = map.ontology.terms.find((t) => t.name === 'Garment')!
    const written = writeTerm(garment)
    expect(written).toContain('    sendBackToTagging: failed, staged -> tagging, cutting\n')
    expect(written).toContain('  ends: [merged]\n')
    writeInto(repo, { 'codegraph/terms/garment.md': written })
    const again = await readMap(repo, live)
    expect(again.ontology.terms.find((t) => t.name === 'Garment')!.lifecycle).toEqual(LIFECYCLE)
    writeInto(repo, { 'codegraph/terms/garment.md': GARMENT_TERM })
  })

  it('says plainly what in a lifecycle it cannot read', async () => {
    writeInto(repo, {
      'codegraph/terms/outfit.md': [
        '---',
        'term: Outfit',
        'lifecycle:',
        '  statuses: { planned: Picked for a day. }',
        '  moves: { wear: planned }',
        '---',
        'Garments worn together.',
        '',
      ].join('\n'),
    })
    const map = await readMap(repo, live)
    expect(map.problems).toEqual([
      'Outfit has a lifecycle without the field that holds its status.',
      'Outfit\'s move wear is not written as from -> to, like "planned -> worn".',
    ])
    writeInto(repo, { 'codegraph/terms/outfit.md': '---\nterm: Outfit\n---\nGarments worn together.\n' })
  })
})

describe('an entity on the map', () => {
  it("knows each entity's store and the module that keeps it", async () => {
    const [garment] = (await readMap(repo, live)).entities
    expect(garment).toMatchObject({ term: 'Garment', store: 'store:db:garments', keeper: 'api:module:garments-manager', field: 'status' })
    expect(garment!.statuses).toEqual(LIFECYCLE.statuses)
  })

  it('knows where each move is written, and what sets it off', async () => {
    const [garment] = (await readMap(repo, live)).entities
    expect(garment!.moves).toEqual([
      {
        name: 'addPhotoGarment',
        from: ['new'],
        to: ['cutting'],
        at: { file: 'functions/garments.ts', line: 5 },
        features: ['api:feature:add-garment'],
        triggers: ['api:trigger:api'],
        pages: ['api:page:upload'],
      },
      {
        name: 'saveCutout',
        from: ['cutting'],
        to: ['tagging'],
        at: { file: 'functions/garments.ts', line: 7 },
        features: ['api:feature:cutting'],
        triggers: ['api:trigger:photo-kept'],
        pages: [],
      },
      {
        name: 'saveTags',
        from: ['tagging'],
        to: ['staged'],
        at: { file: 'functions/garments.ts', line: 10 },
        features: ['api:feature:tagging'],
        triggers: ['api:trigger:cutout-kept'],
        pages: [],
      },
      {
        name: 'markFailed',
        from: ['cutting', 'tagging'],
        to: ['failed'],
        at: { file: 'functions/garments.ts', line: 12 },
        features: ['api:feature:cutting', 'api:feature:tagging'],
        triggers: ['api:trigger:cutout-kept', 'api:trigger:photo-kept'],
        pages: [],
      },
      // Listed in the lifecycle, with no move tag in the code: not built yet.
      { name: 'sendBackToTagging', from: ['failed', 'staged'], to: ['tagging', 'cutting'], at: null, features: [], triggers: [], pages: [] },
    ])
  })

  it('knows the pieces that reach its keeping module but move nothing: the ones that only read it', async () => {
    const [garment] = (await readMap(repo, live)).entities
    expect(garment!.readers).toEqual(['api:feature:list-closet'])
  })

  it('finds its status compared outside the keeping module, so someone can judge each', async () => {
    writeInto(repo, {
      'functions/cutting.ts': [
        '// codegraph: feature cutting uses garments-manager',
        "import { markFailed, saveCutout } from './garments' // codegraph: wire saves the cutout, or marks it failed",
        'type G = { status: string }',
        "export const cut = (g: G) => (g.status !== 'cutting' ? null : saveCutout() ?? markFailed())",
        "export const late = (g: G) => ['tagging', 'cutting'].includes(g.status)",
        "export const kind = (g: G) => { switch (g.status) { case 'staged': return 1; default: return 0 } }",
        "export const query = (db: { where: (...a: unknown[]) => unknown }) => db.where('status', '==', 'failed')",
        "export const other = (p: { status: string }) => p.status === 'fulfilled'",
        '',
      ].join('\n'),
    })
    const [garment] = (await readMap(repo, live)).entities
    expect(garment!.compared).toEqual([
      { file: 'functions/cutting.ts', line: 4, card: 'api:feature:cutting', words: ['cutting'] },
      { file: 'functions/cutting.ts', line: 5, card: 'api:feature:cutting', words: ['tagging', 'cutting'] },
      { file: 'functions/cutting.ts', line: 6, card: 'api:feature:cutting', words: ['staged'] },
      { file: 'functions/cutting.ts', line: 7, card: 'api:feature:cutting', words: ['failed'] },
    ])
    const said = await describeMap(repo)
    expect(said).toContain('    Its status compared outside module garments-manager; each only shows it, or decides what only the module should:')
    expect(said).toContain('      functions/cutting.ts:5, feature cutting: tagging, cutting')
    writeInto(repo, {
      'functions/cutting.ts': [
        '// codegraph: feature cutting uses garments-manager',
        "import { markFailed, saveCutout } from './garments' // codegraph: wire saves the cutout, or marks it failed",
        'export const cut = () => saveCutout() ?? markFailed()',
        '',
      ].join('\n'),
    })
  })

  it('reads a move tag it cannot make sense of as a problem, not a move', async () => {
    writeInto(repo, {
      'functions/garments-extra.ts': [
        '// codegraph: module garments-manager',
        '// codegraph: move purge staged',
        'export const purge = () => null',
        '',
      ].join('\n'),
    })
    const map = await readMap(repo, live)
    expect(map.problems).toEqual(['functions/garments-extra.ts has a move tag the reader cannot read: "move purge staged". It is written move <name> <from> -> <to>.'])
    writeInto(repo, { 'functions/garments-extra.ts': '// codegraph: module garments-manager\nexport const nothing = 0\n' })
  })
})

describe('an entity told to an agent', () => {
  it('says each entity, its statuses and its moves, with where each is written and what sets it off', async () => {
    const said = await describeMap(repo)
    expect(said).toContain('Entities:')
    expect(said).toContain('  Garment, kept in store garments by module garments-manager, its status in the field status')
    expect(said).toContain('      merged (an end): The duplicate check has looked at it.')
    expect(said).toContain(
      '      markFailed: cutting, tagging -> failed, at functions/garments.ts:12. Called by feature cutting, feature tagging; started by trigger cutout-kept, trigger photo-kept.',
    )
    expect(said).toContain('      addPhotoGarment: new -> cutting, at functions/garments.ts:5. Called by feature add-garment; started by trigger api, page upload.')
    expect(said).toContain('      sendBackToTagging: failed, staged -> tagging, cutting, not built: no move tag in the code says it.')
  })
})
