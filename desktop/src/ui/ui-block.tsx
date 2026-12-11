// codegraph: tooling
// The page codegraph's live view opens on the dev server, at
// /__codegraph/ui-block: `?name=<folder>/<Name>` draws that UI block,
// `&state=<state>` draws that export of its states file instead, and
// `&options=<JSON>` draws it with those options over the plain ones it must
// have. main.tsx routes here in development only, so it never ships.
import { type ComponentType, type ReactNode } from 'react'
import { Badge, Button, Card, Choices, Field, Lines, Problem, Select, Sheet, ThemeSwitch, Tool, Waiting } from './design-system/kit.js'
import { MarkdownField } from './design-system/markdown-field.js'
import { Prose } from './design-system/prose.js'
import * as badgeStates from './design-system/states/badge.states.js'
import * as buttonStates from './design-system/states/button.states.js'
import * as cardStates from './design-system/states/card.states.js'
import * as choicesStates from './design-system/states/choices.states.js'
import * as fieldStates from './design-system/states/field.states.js'
import * as linesStates from './design-system/states/lines.states.js'
import * as markdownFieldStates from './design-system/states/markdown-field.states.js'
import * as problemStates from './design-system/states/problem.states.js'
import * as proseStates from './design-system/states/prose.states.js'
import * as selectStates from './design-system/states/select.states.js'
import * as sheetStates from './design-system/states/sheet.states.js'
import * as toolStates from './design-system/states/tool.states.js'
import * as waitingStates from './design-system/states/waiting.states.js'

type Entry = {
  block: ComponentType<Record<string, unknown>>
  states: Record<string, ComponentType>
  needs: Record<string, unknown>
}

const nothing = (): undefined => undefined

/** One UI block, its states and the made-up options it must have, held to
 *  the block's own props so a missing one fails to compile. */
const entry = <P extends object>(block: ComponentType<P>, states: Record<string, ComponentType>, needs: P): Entry => ({
  block: block as unknown as ComponentType<Record<string, unknown>>,
  states,
  needs: needs as Record<string, unknown>,
})

const blocks: Record<string, Entry> = {
  'actions/Button': entry(Button, buttonStates, { children: 'A button', onClick: nothing }),
  'actions/Tool': entry(Tool, toolStates, { name: 'A tool', on: false, onPick: nothing, children: null }),
  'actions/ThemeSwitch': entry(ThemeSwitch, {}, {}),
  'layout/Card': entry(Card, cardStates, { children: 'A card' }),
  'layout/Sheet': entry(Sheet, sheetStates, { title: 'A sheet', onClose: nothing, children: 'What the sheet holds.' }),
  'forms/Field': entry(Field, fieldStates, { label: 'A field', value: '', onChange: nothing }),
  'forms/Lines': entry(Lines, linesStates, { label: 'Some lines', value: '', rows: 6, onChange: nothing }),
  'forms/MarkdownField': entry(MarkdownField, markdownFieldStates, { label: 'Some words', value: 'Some words, in **Markdown**.', onChange: nothing }),
  'forms/Select': entry(Select, selectStates, { label: 'A choice', value: 'one', options: ['one', 'two', 'three'], onChange: nothing }),
  'forms/Choices': entry(Choices, choicesStates, { label: 'A choice', value: 'one', choices: [{ value: 'one' }, { value: 'two' }], onChange: nothing }),
  'feedback/Badge': entry(Badge, badgeStates, { children: 'a badge' }),
  'feedback/Waiting': entry(Waiting, waitingStates, { what: 'Waiting on something…' }),
  'feedback/Problem': entry(Problem, problemStates, { children: 'Something did not work.' }),
  'text/Prose': entry(Prose, proseStates, { text: 'Some words, in **Markdown**.' }),
}

const own = <T,>(from: Record<string, T>, key: string): T | undefined => (Object.hasOwn(from, key) ? from[key] : undefined)

const optionsIn = (said: string | null): Record<string, unknown> => {
  try {
    const read: unknown = JSON.parse(said ?? '{}')
    return read && typeof read === 'object' && !Array.isArray(read) ? (read as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Room round the block, so marks drawn just outside its edge still show. */
const Room = ({ children }: { children: ReactNode }) => <div style={{ padding: 'var(--spacing-6)' }}>{children}</div>

export const CodegraphUiBlock = () => {
  const ask = new URLSearchParams(location.search)
  const name = ask.get('name') ?? ''
  const found = own(blocks, name)
  if (!found) return <p>No UI block called {name}</p>
  const State = own(found.states, ask.get('state') ?? '')
  if (State) return <Room><State /></Room>
  const Block = found.block
  return (
    <Room>
      <Block {...found.needs} {...optionsIn(ask.get('options'))} />
    </Room>
  )
}
