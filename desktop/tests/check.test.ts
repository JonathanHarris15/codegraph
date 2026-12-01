// codegraph: test module reader
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkRepo, type Mismatch } from '../src/modules/reader/index.js'
import { aMappedRepo, aSoftwareSystem, closeYard, openYard, type Yard } from './yard.js'

let yard: Yard
let repo = ''

beforeAll(() => {
  yard = openYard('check')
  repo = aMappedRepo(yard)
})

afterAll(() => closeYard(yard))

/** Checks the repo with some files added to its live folder, then takes
 *  them away again. A feature added only to show another rule is started by
 *  nothing, so that is told only when asked for. */
const STARTED_BY_NOTHING = 'is started by nothing'
const checkWith = async (files: Record<string, string>, { starts = false } = {}): Promise<Mismatch[]> => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  try {
    return (await checkRepo(repo)).filter((m) => starts || !m.says.includes(STARTED_BY_NOTHING))
  } finally {
    for (const path of Object.keys(files)) rmSync(join(repo, path))
  }
}

const says = (found: Mismatch[]): string[] => found.map((m) => m.says)

describe('checking a repo against its tags', () => {
  it('finds nothing wrong with a repo whose code matches its tags', async () => {
    expect(await checkRepo(repo)).toEqual([])
  })

  it('says a repo with no config is not set up', async () => {
    const plain = aSoftwareSystem(yard, 'plain')
    expect(says(await checkRepo(plain))).toEqual([
      'There is no codegraph.config.json, so this repo is not set up for codegraph.',
    ])
  })

  it('names a code file with no tag, but lets type declarations be', async () => {
    const found = await checkWith({
      'app/modules/helper.ts': 'export const help = 1\n',
      'app/env.d.ts': 'declare const x: number\n',
    })
    expect(found).toEqual([{ file: 'app/modules/helper.ts', line: 1, says: 'It has no tag saying what it belongs to.' }])
  })

  it('names a wire with no words saying what it is for', async () => {
    const found = await checkWith({
      'app/pages/about.tsx': "// codegraph: page about at /about\nimport { writeNote } from '../features/write-note'\nexport const About = () => writeNote('')\n",
    })
    expect(found).toEqual([
      { file: 'app/pages/about.tsx', line: 2, says: 'The wire from page about to feature write-note has no words saying what it is for.' },
    ])
  })

  it('holds a feature to the modules it says it uses', async () => {
    const found = await checkWith({
      'app/features/share-note.ts':
        "// codegraph: feature share-note uses notes, people\nimport { listNotes } from '~/modules/notes' // codegraph: wire finds the note\nexport const share = listNotes\n",
      'app/features/archive.ts':
        "// codegraph: feature archive\nimport { listNotes } from '~/modules/notes' // codegraph: wire finds old notes\nexport const archive = listNotes\n",
    })
    expect(says(found).sort()).toEqual([
      'Feature archive uses module notes but its tag does not say so.',
      'Feature share-note says it uses people, but never does.',
    ])
  })

  it('names a name taken from a module that is not on its front door', async () => {
    const found = await checkWith({
      'app/features/nag.ts':
        "// codegraph: feature nag uses notes\nimport { tellOwner } from '~/modules/notes' // codegraph: wire nags the owner\nexport const nag = tellOwner\n",
    })
    expect(found).toEqual([
      { file: 'app/features/nag.ts', line: 2, says: 'It takes tellOwner from module notes, which is not on its front door.' },
    ])
  })

  it('names a module with no front door that others reach', async () => {
    const found = await checkWith({
      'app/modules/quiet.ts': '// codegraph: module quiet\nexport const hush = 1\n',
      'app/features/listen.ts':
        "// codegraph: feature listen uses quiet\nimport { hush } from '../modules/quiet' // codegraph: wire keeps it down\nexport const listen = hush\n",
    })
    expect(says(found)).toEqual(['Module quiet is reached from outside, but has no front door.'])
  })

  it('keeps each kind of component in its place', async () => {
    const found = await checkWith({
      'app/modules/bad.ts':
        "// codegraph: module bad\n// codegraph: front door bad\nimport { writeNote } from '../features/write-note' // codegraph: wire writes from below\nexport const bad = writeNote\n",
      'app/pages/pay.tsx':
        "// codegraph: page pay at /pay\n// codegraph: store payments in db\nexport const Pay = () => fetch('https://stripe.example') // codegraph: wire to stripe: takes the money\n",
    })
    expect(says(found).sort()).toEqual([
      'A store is kept by a module, but page pay keeps payments.',
      'Module bad reaches feature write-note; a module never reaches a feature, a page or a trigger.',
      'Only a module reaches outside its container, but page pay calls stripe.',
    ])
  })

  it('keeps a feature out of another feature, so shared work goes in a module', async () => {
    const found = await checkWith({
      'app/features/archive.ts':
        "// codegraph: feature archive\nimport { writeNote } from './write-note' // codegraph: wire writes it again\nexport const archive = writeNote\n",
    })
    expect(found).toEqual([
      {
        file: 'app/features/archive.ts',
        line: 2,
        says: 'Feature archive reaches feature write-note; a feature never reaches another feature. Share the work through a module.',
      },
    ])
  })

  it('keeps a trigger thin: it hands every ask to a feature, and the feature uses the module', async () => {
    const found = await checkWith({
      'app/triggers/import.ts':
        "// codegraph: trigger import-notes event\nimport { writeNote } from '../features/write-note' // codegraph: wire writes each note that came in\nimport { listNotes } from '../modules/notes' // codegraph: wire skips notes already kept\nexport const take = (text: string) => listNotes().length ? null : writeNote(text)\n",
    })
    expect(found).toEqual([
      {
        file: 'app/triggers/import.ts',
        line: 3,
        says: 'Trigger import-notes reaches module notes; a trigger only hands an ask to a feature. Give the work to a feature that uses notes.',
      },
    ])
  })

  it('says when a page reaches a module that keeps a store or reaches outside its container', async () => {
    const found = await checkWith({
      'app/pages/quick-note.tsx': [
        '// codegraph: page quick-note at /quick',
        "import { saveNote } from '../modules/notes' // codegraph: wire saves the note",
        "import { send } from '../modules/mail' // codegraph: wire sends it on",
        "import { shorten } from '../modules/words' // codegraph: wire shortens what was typed",
        "export const Quick = () => <button onClick={() => send(saveNote(shorten('hi')))}>Save</button>",
        '',
      ].join('\n'),
      'app/modules/mail.ts': "// codegraph: module mail\n// codegraph: front door send\nexport const send = (x: unknown) => fetch('https://mail.example', { body: String(x) })\n",
      'app/modules/words.ts': '// codegraph: module words\n// codegraph: front door shorten\nexport const shorten = (s: string) => s.slice(0, 10)\n',
    })
    expect(found).toEqual([
      {
        file: 'app/pages/quick-note.tsx',
        line: 2,
        says: 'Page quick-note reaches module notes, which keeps the store notes; a page hands what a person sets off to a feature. Ask a feature that uses notes.',
      },
      {
        file: 'app/pages/quick-note.tsx',
        line: 3,
        says: 'Page quick-note reaches module mail, which reaches outside its container; a page hands what a person sets off to a feature. Ask a feature that uses mail.',
      },
    ])
  })

  it("lets a page take a plain helper from a file of a store's module that touches nothing outside", async () => {
    const found = await checkWith({
      'app/modules/note-shape.ts': '// codegraph: module notes\n// codegraph: front door blankNote\nexport const blankNote = () => ({ id: "", text: "" })\n',
      'app/pages/draft.tsx': [
        '// codegraph: page draft at /draft',
        "import { blankNote } from '../modules/note-shape' // codegraph: wire starts from a blank note",
        'export const Draft = () => <p>{blankNote().text}</p>',
        '',
      ].join('\n'),
    })
    expect(found).toEqual([])
  })

  it('follows a file of a module to the files it uses inside that module', async () => {
    const found = await checkWith({
      'app/modules/note-door.ts': "// codegraph: module notes\n// codegraph: front door keepNote\nimport { saveNote } from './notes'\nexport const keepNote = (t: string) => saveNote(t)\n",
      'app/pages/draft.tsx': "// codegraph: page draft at /draft\nimport { keepNote } from '../modules/note-door' // codegraph: wire keeps the draft\nexport const Draft = () => <button onClick={() => keepNote('x')}>Keep</button>\n",
    })
    expect(says(found)).toEqual([
      'Page draft reaches module notes, which keeps the store notes; a page hands what a person sets off to a feature. Ask a feature that uses notes.',
    ])
  })

  it('lets a page take only types from a module that keeps a store', async () => {
    const found = await checkWith({
      'app/pages/note.tsx': [
        '// codegraph: page note at /notes/:id',
        "import type { Note } from '../modules/notes' // codegraph: wire shows the note it is handed",
        'export const NotePage = ({ note }: { note: Note }) => <p>{note.text}</p>',
        '',
      ].join('\n'),
    })
    expect(found).toEqual([])
  })

  it('says when nothing starts a feature: no page asks it and no trigger starts it', async () => {
    const found = await checkWith({
      'app/features/archive-note.ts': "// codegraph: feature archive-note uses notes\nimport { saveNote } from '../modules/notes' // codegraph: wire keeps the note archived\nexport const archive = () => saveNote('')\n",
    }, { starts: true })
    expect(found).toEqual([
      {
        file: 'app/features/archive-note.ts',
        line: 1,
        says: 'Feature archive-note is started by nothing: no page asks it and no trigger starts it. Wire it to the page or trigger it is reached through, or take it away.',
      },
    ])
  })

  it('sees a reach outside the container in the code itself, not only where a tag says so', async () => {
    const found = await checkWith({
      'app/features/run.ts': [
        '// codegraph: feature run',
        "import { execFile } from 'node:child_process'",
        "import type { BrowserWindow } from 'electron'",
        "export const run = (w?: BrowserWindow) => execFile(process.env.SHELL ?? 'sh')",
        '',
      ].join('\n'),
      'app/pages/news.tsx': "// codegraph: page news at /news\nexport const News = () => fetch('https://news.example')\n",
      'app/pages/pay.tsx':
        "// codegraph: page pay at /pay\nexport const Pay = () => fetch('https://stripe.example') // codegraph: wire to stripe: takes the money\n",
      'app/modules/disk.ts': "// codegraph: module disk\nimport { readFileSync } from 'node:fs'\nexport const read = () => readFileSync('x')\n",
    })
    expect(found).toEqual([
      { file: 'app/features/run.ts', line: 2, says: 'Only a module reaches outside its container, but feature run imports node:child_process.' },
      { file: 'app/features/run.ts', line: 4, says: 'Only a module reaches outside its container, but feature run reads the environment.' },
      { file: 'app/pages/news.tsx', line: 2, says: 'Only a module reaches outside its container, but page news calls fetch.' },
      { file: 'app/pages/pay.tsx', line: 2, says: 'Only a module reaches outside its container, but page pay calls stripe.' },
    ])
  })

  it('reads a require the way it reads an import, so a CommonJS feature can keep its uses', async () => {
    const found = await checkWith({
      'app/features/post-note.js': [
        '// codegraph: feature post-note uses notes',
        "const { listNotes } = require('../modules/notes') // codegraph: wire finds the notes",
        'module.exports = { post: () => listNotes() }',
        '',
      ].join('\n'),
    })
    expect(says(found)).toEqual([])
  })

  it('holds a require to the front door, name by name, but lets it take the module whole', async () => {
    const found = await checkWith({
      'app/features/nag-again.js':
        "// codegraph: feature nag-again uses notes\nconst { tellOwner } = require('../modules/notes') // codegraph: wire nags the owner\nmodule.exports = tellOwner\n",
      'app/features/tidy-up.js':
        "// codegraph: feature tidy-up uses notes\nconst notes = require('../modules/notes') // codegraph: wire reads every note\nmodule.exports = () => notes.listNotes()\n",
    })
    expect(says(found)).toEqual(['It takes tellOwner from module notes, which is not on its front door.'])
  })

  it('wants a wire\'s words on the line the import starts on, or on a line of their own above it', async () => {
    const late = await checkWith({
      'app/features/gather.ts': [
        '// codegraph: feature gather uses notes',
        'import {',
        '  listNotes,',
        "} from '../modules/notes' // codegraph: wire gathers the notes",
        'export const Gather = () => listNotes().length',
        '',
      ].join('\n'),
    })
    expect(says(late)).toEqual(['The wire from feature gather to module notes has no words saying what it is for.'])

    const above = await checkWith({
      'app/features/gather.ts': [
        '// codegraph: feature gather uses notes',
        '// codegraph: wire gathers the notes',
        'import {',
        '  listNotes,',
        "} from '../modules/notes'",
        'export const Gather = () => listNotes().length',
        '',
      ].join('\n'),
    })
    expect(says(above)).toEqual([])
  })

  it('passes on what the reader could not place', async () => {
    const found = await checkWith({ 'loose.ts': '// codegraph: module loose\n' })
    expect(says(found)).toEqual(["loose.ts is not in any container's folders"])
  })
})

describe('holding the code to its DESIGN.md (ADR 0024)', () => {
  const DESIGN = [
    '---',
    'name: Daylight',
    'colors:',
    '  blue-500: "#2563eb"',
    '  paper: "#ffffff"',
    '  action: "{colors.blue-500}"',
    'spacing:',
    '  md: 16px',
    'rounded:',
    '  md: 8px',
    '---',
    '',
  ].join('\n')
  const THEME = [
    '/* codegraph: module design-system */',
    '/* codegraph: theme */',
    ':root {',
    '  --colors-blue-500: #2563EB;',
    '  --colors-paper: #fff;',
    '  --colors-action: var(--colors-blue-500);',
    '  --spacing-md: 16px;',
    '  --rounded-md: 8px;',
    '}',
    '',
  ].join('\n')
  const page = (...lines: string[]): string => ['// codegraph: page styled at /styled', ...lines, ''].join('\n')

  it('finds nothing wrong when the theme matches DESIGN.md and the code uses its tokens', async () => {
    const found = await checkWith({
      'DESIGN.md': DESIGN,
      'app/theme.css': THEME,
      'app/pages/styled.tsx': page("export const S = () => <b style={{ color: 'var(--colors-action)', padding: 'var(--spacing-md)' }} />"),
    })
    expect(found).toEqual([])
  })

  it('wants a file tagged as the theme the code makes from DESIGN.md', async () => {
    const found = await checkWith({ 'DESIGN.md': DESIGN })
    expect(found).toEqual([
      { file: 'DESIGN.md', line: 1, says: 'DESIGN.md has tokens, but no file is tagged `theme` to say where the code makes them.' },
    ])
  })

  it('holds the theme to DESIGN.md, token for token', async () => {
    const theme = THEME.replace('  --colors-paper: #fff;\n', '')
      .replace('--spacing-md: 16px', '--spacing-md: 12px')
      .replace('}', '  --colors-ink: #111;\n}')
    const found = await checkWith({ 'DESIGN.md': DESIGN, 'app/theme.css': theme })
    expect(found).toEqual([
      { file: 'app/theme.css', line: 1, says: 'The theme has no --colors-paper for colors.paper, which DESIGN.md has as #ffffff.' },
      { file: 'app/theme.css', line: 6, says: '--spacing-md is 12px here, but DESIGN.md has spacing.md as 16px.' },
      { file: 'app/theme.css', line: 8, says: '--colors-ink is not a token in DESIGN.md. Add it there, or take it out of the theme.' },
    ])
  })

  it('names a raw colour where a token belongs, and the token that has that value', async () => {
    const found = await checkWith({
      'DESIGN.md': DESIGN,
      'app/theme.css': THEME,
      'app/pages/styled.tsx': page(
        '// A colour in a comment, #abc, is not one.',
        "export const S = () => <b style={{ color: '#FFF', background: 'rgb(1, 2, 3)' }} />",
      ),
    })
    expect(found).toEqual([
      { file: 'app/pages/styled.tsx', line: 3, says: 'A raw colour, #FFF, where a token belongs: colors.paper is that colour, so use var(--colors-paper).' },
      { file: 'app/pages/styled.tsx', line: 3, says: 'A raw colour, rgb(1, 2, 3), where a token belongs. Add it to DESIGN.md, or use one it has.' },
    ])
  })

  it('names a raw space or corner where a token belongs, in styles and stylesheets', async () => {
    const found = await checkWith({
      'DESIGN.md': DESIGN,
      'app/theme.css': THEME,
      'app/pages/card.css': '/* codegraph: page styled */\n.card {\n  padding: 16px;\n  border-radius: 3px;\n  margin: 0;\n  width: 200px;\n}\n',
      'app/pages/styled.tsx': page("export const S = () => <b style={{ gap: '12px' }} />"),
    })
    expect(says(found)).toEqual([
      'A raw size, 16px, where a token belongs: spacing.md is that size, so use var(--spacing-md).',
      'A raw corner, 3px, where a token belongs. Add it to DESIGN.md, or use one it has.',
      'A raw size, 12px, where a token belongs. Add it to DESIGN.md, or use one it has.',
    ])
  })

  it('names code that skips a purpose token for the raw one under it', async () => {
    const found = await checkWith({
      'DESIGN.md': DESIGN,
      'app/theme.css': THEME,
      'app/pages/styled.tsx': page("export const S = () => <b style={{ color: 'var(--colors-blue-500)', background: 'var(--colors-paper)' }} />"),
    })
    expect(found).toEqual([
      {
        file: 'app/pages/styled.tsx',
        line: 2,
        says: 'It uses colors.blue-500, a raw token, where a token for what it is for belongs: colors.action names it.',
      },
    ])
  })

  it('lets an exception break the design system on purpose, and keeps why, apart', async () => {
    const found = await checkWith({
      'DESIGN.md': DESIGN,
      'app/theme.css': THEME,
      'app/pages/styled.tsx': page(
        "export const Logo = () => <b style={{ color: '#ff6600' }} /> // codegraph: exception the brand logo's own orange",
        '// codegraph: exception the map tiles come in this grey',
        "export const Tile = () => <b style={{ background: '#e5e5e5' }} />",
        "export const Odd = () => <b style={{ color: '#123456' }} /> // codegraph: exception",
      ),
    })
    expect(found).toEqual([
      { file: 'app/pages/styled.tsx', line: 2, says: 'A raw colour, #ff6600, where a token belongs. Add it to DESIGN.md, or use one it has.', onPurpose: "the brand logo's own orange" },
      { file: 'app/pages/styled.tsx', line: 4, says: 'A raw colour, #e5e5e5, where a token belongs. Add it to DESIGN.md, or use one it has.', onPurpose: 'the map tiles come in this grey' },
      { file: 'app/pages/styled.tsx', line: 5, says: 'An exception says why it breaks the design system, after `exception`.' },
      { file: 'app/pages/styled.tsx', line: 5, says: 'A raw colour, #123456, where a token belongs. Add it to DESIGN.md, or use one it has.' },
    ])
  })

  it('leaves colours alone in a repo with no DESIGN.md to hold them to', async () => {
    const found = await checkWith({ 'app/pages/styled.tsx': page("export const S = () => <b style={{ color: '#fff' }} />") })
    expect(found).toEqual([])
  })
})
