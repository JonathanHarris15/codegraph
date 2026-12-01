// codegraph: module sketch-editor
import type { Level, Note, SketchCard, SketchField, SketchWire, WireSides } from '../../modules/sketches/index.js'
import type { CardType } from '../../modules/card-types/schema.js'
import { keepsThings, kindsAt, kindsInCode, levelInside } from '../../modules/card-types/kinds.js'
import { WIRE_KINDS } from '../../modules/wording/index.js'
import { blankCard, isHub, isStore, wireOfHub, wireStores, hubOf, type CardLook } from '../../modules/sketches/schema.js'
import type { Arrangement } from '../../modules/arrangements/schema.js' // codegraph: wire keeps where each card sits
import { BLANK_LOOK, TEMPLATES } from './card-looks.js'
import { sizeOf, wordsWidth } from './map-layout.js'

export type { Arrangement }

export { levelInside }

/** The level drawn inside a card. A store's inner stores are drawn inside it
 *  at its own level, since they are stores too, not code (ADR 0023). */
export const levelIn = (card: { level: Level; kind: string }): Level =>
  isStore(card.kind) ? card.level : levelInside[card.level]

/** What can be put inside a card: inside a database, stores; inside a store,
 *  the stores that live inside it; anywhere else, what its level offers. */
export const choicesIn = (card: { level: Level; kind: string }, types: CardType[] = []): { name: string; choices: CardChoice[] }[] =>
  keepsThings(card.kind) && card.level === 'container'
    ? [{ name: '', choices: [storeChoice('store')] }]
    : isStore(card.kind)
      ? [{ name: '', choices: [storeChoice('inner store')] }]
      : choicesAt(levelIn(card), types)

const storeChoice = (kind: string): CardChoice => ({ key: kind, kind, hint: kindHints[kind] ?? '' })

/** Whether a wire's end is a hub on the border of the card it is drawn in. */
export const endsAtHub = (end: string): boolean => isHub(end)
/** The hub a wire makes where it meets the border of an open card. */
export const hubOfWire = (wireId: string): string => hubOf(wireId)

/** The levels where a person makes up their own types of card. */
export const ownTypesAt = (level: Level): boolean => level === 'container' || level === 'component'

/** Something a card can be made as, from the library or the quick menu. */
export type CardChoice = { key: string; kind: string; look?: CardLook; hint: string }

/** What can be put on a level, in groups: what the app knows, then the types
 *  a person has saved. */
export const choicesAt = (level: Level, types: CardType[] = []): { name: string; choices: CardChoice[] }[] => {
  const fromCode = (kind: string): CardChoice => ({
    key: kind,
    kind,
    ...(TEMPLATES[kind] ? { look: TEMPLATES[kind] } : {}),
    hint: kindHints[kind] ?? '',
  })
  const known = kindGroups(level).map((group) => ({
    name: group.name,
    choices: group.kinds.map((kind): CardChoice => ({
      key: kind,
      kind,
      ...(kind === 'card' ? { look: BLANK_LOOK } : {}),
      hint: kindHints[kind] ?? '',
    })),
  }))
  if (!ownTypesAt(level)) return known
  const templates = kindsInCode[level]!.filter((kind) => TEMPLATES[kind])
  return [
    ...known,
    { name: 'Templates', choices: templates.map(fromCode) },
    ...(types.some((type) => !TEMPLATES[type.name]) && types.length
      ? [
          {
            name: 'Your types',
            // A template's look kept from the code is still that template.
            choices: types.filter((type) => !TEMPLATES[type.name]).map((type): CardChoice => ({
              key: `type:${type.id}`,
              kind: type.name,
              look: { icon: type.icon, shape: type.shape, color: type.color },
              hint: 'Your own type',
            })),
          },
        ]
      : []),
  ]
}

/** One line on what each kind of card is, in the glossary's words, for the
 *  card library to say beside it. */
export const kindHints: Record<string, string> = {
  card: 'Pick its type and look',
  person: 'Someone who uses the software',
  'software system': 'One thing people use, in one repo or more',
  'shallow software system': 'Run by someone else; no repo here',
  'web app': 'A site served to a browser',
  'browser app': 'Runs in the browser',
  server: 'Answers requests',
  'desktop app': 'A program on a computer',
  'mobile app': 'An app on a phone',
  database: 'Keeps data',
  'files on disk': 'Keeps files',
  function: 'Runs when called, then stops',
  'command-line tool': 'Run from a terminal',
  page: 'What a person sees and acts through',
  feature: 'One thing someone asks for',
  module: 'Real work behind a small front door',
  trigger: 'Starts a feature on a schedule or event',
  file: 'Code, and the names in it',
  store: 'Keeps one kind of record, field by field',
  'inner store': 'Lives inside each record of its store',
}

/** The kinds for one level, grouped the way the canvas lays them out, for
 *  the card library to offer. A level with one group gives it no heading. */
export const kindGroups = (level: Level): { name: string; kinds: string[] }[] =>
  level === 'system'
    ? [
        { name: 'Software', kinds: ['software system', 'shallow software system'] },
        { name: 'People', kinds: ['person'] },
      ]
    : [{ name: '', kinds: kindsAt[level] }]

export const wireKinds = WIRE_KINDS

/** The kind a wire drawn between two cards most likely is, which the person
 *  can change. */
export const kindBetween = (from: SketchCard | undefined, to: SketchCard | undefined): string =>
  // A person uses the software; they do not call it.
  from?.kind === 'person'
    ? 'uses'
    : isStore(from?.kind ?? '') && isStore(to?.kind ?? '')
    ? 'points at'
    : from?.kind === 'page' && to?.kind === 'page'
    ? 'leads to'
    : from?.kind === 'page' && to?.kind === 'feature'
      ? 'asks'
      : from?.kind === 'page' && to?.kind === 'module'
        ? 'reads'
        : from?.kind === 'trigger'
          ? 'starts'
          : /database|files/.test(to?.kind ?? '')
            ? 'keeps'
            : from?.level === 'system'
              ? 'calls'
              : 'uses'

const newId = (): string => crypto.randomUUID()

/** Changes the card at the end of a path, and nothing else. */
export const changeAt = (root: SketchCard, path: string[], change: (card: SketchCard) => SketchCard): SketchCard => {
  if (path.length <= 1) return change(root)
  const [, next, ...rest] = path
  return {
    ...root,
    children: root.children.map((child) => (child.id === next ? changeAt(child, [next!, ...rest], change) : child)),
  }
}

/** Pins every card on a level where the canvas shows it, so from then on a
 *  card is where a person can see it is, and moving one moves only that one. */
export const pinAll = (focus: SketchCard, arrangement: Arrangement): SketchCard => {
  const at = new Map(arrangement.map((a) => [a.id, a]))
  return {
    ...focus,
    children: focus.children.map((child) => {
      const spot = at.get(child.id)
      return spot && (child.x === undefined || child.y === undefined) ? { ...child, x: spot.x, y: spot.y } : child
    }),
  }
}

/** A new card centred where the person put it, of the kind they picked. Given
 *  a card to come from, it is wired to that card too, the way dragging a wire
 *  onto empty board and picking a kind does. Coming from a hub, the wire runs
 *  the way the hub's own wire does, and is of the same kind. */
export const placeCard = (
  focus: SketchCard,
  at: { x: number; y: number },
  kind = '',
  from = '',
  hub?: { into: boolean; kind: string },
  look?: CardLook,
  shape?: 'curved' | 'square',
): [SketchCard, string] => {
  const level = levelIn(focus)
  const type = kind || choicesIn(focus)[0]?.choices[0]?.kind || kindsAt[level][0] || ''
  // A new store is fixed, with no fields yet: the shape is the person's to say.
  const blank = { ...blankCard(newId(), '', level, type), ...(isStore(type) ? { fields: [], others: '' } : {}) }
  const shown = look ?? (type === 'card' ? BLANK_LOOK : undefined)
  const card: SketchCard = shown ? { ...blank, look: shown } : blank
  const { w, h } = sizeOf(card)
  const placed: SketchCard = { ...card, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) }
  const next = { ...focus, children: [...focus.children, placed] }
  if (from && isHub(from) && hub) {
    const [wired] = hub.into ? addWire(next, from, card.id, hub.kind, undefined, shape) : addWire(next, card.id, from, hub.kind, undefined, shape)
    return [wired, card.id]
  }
  if (!from || !focus.children.some((c) => c.id === from)) return [next, card.id]
  const [wired] = addWire(next, from, card.id, undefined, undefined, shape)
  return [wired, card.id]
}

export const placeNote = (focus: SketchCard, at: { x: number; y: number }): [SketchCard, string] => {
  const note: Note = { id: newId(), text: '', x: Math.round(at.x - 90), y: Math.round(at.y - 30) }
  return [{ ...focus, notes: [...focus.notes, note] }, note.id]
}

/** Moves cards, notes and wires' sentences to where they were put down. Moving
 *  a card lets go of any sentence moved on a wire it joins, which goes back to
 *  the wire's own line (ADR 0041). */
export const moveThings = (focus: SketchCard, moves: Arrangement): SketchCard => {
  const to = new Map(moves.map((m) => [m.id, m]))
  /** How far a card that had a place was moved. */
  const by = (id: string): { x: number; y: number } | null => {
    const card = focus.children.find((c) => c.id === id)
    const m = to.get(id)
    return card && m && card.x !== undefined && card.y !== undefined ? { x: Math.round(m.x) - card.x, y: Math.round(m.y) - card.y } : null
  }
  return {
    ...focus,
    children: focus.children.map((c) => {
      const m = to.get(c.id)
      return m ? { ...c, x: Math.round(m.x), y: Math.round(m.y) } : c
    }),
    notes: focus.notes.map((n) => {
      const m = to.get(n.id)
      return m ? { ...n, x: Math.round(m.x), y: Math.round(m.y) } : n
    }),
    wires: focus.wires.map((w) => {
      const m = to.get(w.id)
      if (m) return { ...w, x: Math.round(m.x), y: Math.round(m.y) }
      if (!to.has(w.from) && !to.has(w.to)) return w
      const { x: _x, y: _y, ...free } = w
      // A right-angle wire whose two cards move together keeps its bends,
      // moved with them. Moving one card alone leaves them where they were.
      const a = by(w.from)
      const b = by(w.to)
      if (w.bends && a && b && a.x === b.x && a.y === b.y) return { ...free, bends: w.bends.map((p) => ({ x: p.x + a.x, y: p.y + a.y })) }
      return free
    }),
  }
}

/** Moves the picked cards and notes by an amount, for the arrow keys. */
export const nudge = (focus: SketchCard, ids: string[], dx: number, dy: number): SketchCard =>
  moveThings(
    focus,
    [...focus.children, ...focus.notes]
      .filter((thing) => ids.includes(thing.id) && thing.x !== undefined && thing.y !== undefined)
      .map((thing) => ({ id: thing.id, x: thing.x! + dx, y: thing.y! + dy })),
  )

export const addWire = (
  focus: SketchCard,
  from: string,
  to: string,
  kind?: string,
  sides?: WireSides,
  shape?: 'curved' | 'square',
): [SketchCard, string] => {
  const plugged = sides && (sides.from || sides.to) ? { sides: { ...(sides.from ? { from: sides.from } : {}), ...(sides.to ? { to: sides.to } : {}) } } : {}
  // One wire between the same two cards is enough; drawing it again picks it,
  // and plugs it in where it was drawn this time.
  const already = focus.wires.find((w) => w.from === from && w.to === to)
  if (already) {
    if (!plugged.sides) return [focus, already.id]
    return [{ ...focus, wires: focus.wires.map((w) => (w.id === already.id ? { ...w, ...plugged } : w)) }, already.id]
  }
  const wire: SketchWire = {
    id: newId(),
    from,
    to,
    kind: kind ?? kindBetween(focus.children.find((c) => c.id === from), focus.children.find((c) => c.id === to)),
    words: '',
    ...plugged,
    ...(shape ? { shape } : {}),
  }
  return [{ ...focus, wires: [...focus.wires, wire] }, wire.id]
}

/** Takes the wires inside a card that end at the hubs of these wires, and in
 *  turn whatever hung off the wires taken. */
const withoutHubs = (card: SketchCard, gone: Set<string>): SketchCard => {
  if (gone.size === 0) return card
  const lost = new Set(card.wires.filter((w) => gone.has(wireOfHub(w.from)) || gone.has(wireOfHub(w.to))).map((w) => w.id))
  if (lost.size === 0) return card
  return { ...card, wires: card.wires.filter((w) => !lost.has(w.id)), children: card.children.map((c) => withoutHubs(c, lost)) }
}

/** Points one end of a wire at another card, plugged into a side of it if
 *  given. The card it let go of loses the hub the wire had on its border, and
 *  what was wired to it. */
export const rewire = (
  focus: SketchCard,
  id: string,
  end: 'from' | 'to',
  card: string,
  side?: 'n' | 'e' | 's' | 'w',
  /** Where along that side it meets, as a share of it. */
  share?: number,
): SketchCard => {
  const wire = focus.wires.find((w) => w.id === id)
  if (!wire || (end === 'from' ? wire.to : wire.from) === card) return focus
  const at = side ? share : undefined
  if (wire[end] === card && wire.sides?.[end] === side && wire.along?.[end] === at) return focus
  const was = wire[end]
  const { [end]: _old, ...kept } = wire.sides ?? {}
  const sides = side ? { ...kept, [end]: side } : kept
  const { [end]: _oldAt, ...keptAt } = wire.along ?? {}
  const along = at !== undefined ? { ...keptAt, [end]: at } : keptAt
  // Bends made for one card mean nothing once the wire reaches another.
  const { sides: _sides, along: _along, bends, ...bare } = wire
  const moved = {
    ...bare,
    [end]: card,
    ...(Object.keys(sides).length > 0 ? { sides } : {}),
    ...(Object.keys(along).length > 0 ? { along } : {}),
    ...(bends && was === card ? { bends } : {}),
  }
  return {
    ...focus,
    wires: focus.wires.map((w) => (w.id === id ? moved : w)),
    children: was === card ? focus.children : focus.children.map((c) => (c.id === was ? withoutHubs(c, new Set([id])) : c)),
  }
}

/** Where a right-angle wire turns, in the level's own space; none, and it
 *  finds its own way again. */
export const bendWire = (focus: SketchCard, id: string, bends: { x: number; y: number }[] | undefined): SketchCard => ({
  ...focus,
  wires: focus.wires.map((w) => {
    if (w.id !== id) return w
    const { bends: _was, ...bare } = w
    return bends?.length ? { ...bare, bends: bends.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) } : bare
  }),
})

/** Draws a wire curved or at right angles, whatever the board draws the rest. */
export const shapeWire = (focus: SketchCard, id: string, shape: 'curved' | 'square'): SketchCard => ({
  ...focus,
  wires: focus.wires.map((w) => (w.id === id ? { ...w, shape } : w)),
})

export type Picked =
  | { kind: 'card'; card: SketchCard }
  | { kind: 'wire'; wire: SketchWire }
  | { kind: 'note'; note: Note }
  | null

export const pick = (focus: SketchCard, id: string): Picked => {
  const card = focus.children.find((c) => c.id === id)
  if (card) return { kind: 'card', card }
  const wire = focus.wires.find((w) => w.id === id)
  if (wire) return { kind: 'wire', wire }
  const note = focus.notes.find((n) => n.id === id)
  return note ? { kind: 'note', note } : null
}

export const changeCard = (focus: SketchCard, id: string, change: Partial<SketchCard>): SketchCard => ({
  ...focus,
  children: focus.children.map((c) => (c.id === id ? { ...c, ...change } : c)),
})

/** A whole sketch with every field that points at a store wired to it, after
 *  any change, wherever on the sketch the change was. */
export const wireAllStores = (root: SketchCard): SketchCard => wireStores(root)

/** Sets a store's fields. A field that points at a store drawn beside it
 *  wires the two, unless they are wired that way already, worded by the field. */
export const setFields = (focus: SketchCard, id: string, fields: SketchField[] | null): SketchCard =>
  wireStores(changeCard(focus, id, { fields }))

/** Adds a store, by name, inside a card on the level: a store inside a
 *  database, or an inner store inside a store. It is fixed with no fields yet,
 *  and the canvas lays it out. */
export const addStoreInside = (focus: SketchCard, holderId: string, name: string): [SketchCard, string] => {
  const holder = focus.children.find((c) => c.id === holderId)
  if (!holder) return [focus, '']
  const kind = isStore(holder.kind) ? 'inner store' : 'store'
  const store: SketchCard = { ...blankCard(newId(), name, levelIn(holder), kind), fields: [], others: '' }
  return [changeCard(focus, holderId, { children: [...holder.children, store] }), store.id]
}

export const changeWire = (focus: SketchCard, id: string, change: Partial<SketchWire>): SketchCard => ({
  ...focus,
  wires: focus.wires.map((w) => (w.id === id ? { ...w, ...change } : w)),
})

export const changeNote = (focus: SketchCard, id: string, change: Partial<Note>): SketchCard => ({
  ...focus,
  notes: focus.notes.map((n) => (n.id === id ? { ...n, ...change } : n)),
})

/** The words of whatever an id is: a card's name, a wire's words, a note. */
export const retext = (focus: SketchCard, id: string, text: string): SketchCard => {
  const picked = pick(focus, id)
  if (picked?.kind === 'card') return changeCard(focus, id, { name: text })
  if (picked?.kind === 'wire') return changeWire(focus, id, { words: text })
  if (picked?.kind === 'note') return changeNote(focus, id, { text })
  return focus
}

/** Moves cards apart where a wire's words would not fit between them: the
 *  card a wire points to steps aside, the way it already faces. */
export const makeRoom = (focus: SketchCard): SketchCard => {
  const at = new Map(focus.children.map((c) => [c.id, { ...c }]))
  for (const wire of focus.wires) {
    const from = at.get(wire.from)
    const to = at.get(wire.to)
    if (!from || !to || from.x === undefined || from.y === undefined || to.x === undefined || to.y === undefined) continue
    const a = { ...sizeOf(from), x: from.x, y: from.y }
    const b = { ...sizeOf(to), x: to.x, y: to.y }
    // Only cards side by side carry their words between them.
    const sideBySide = Math.abs(b.x + b.w / 2 - (a.x + a.w / 2)) > Math.max(a.w, b.w) / 2
    // Only cards roughly level with each other: one well above the other
    // sends its wire round the side, with room enough.
    const level = Math.abs(b.y + b.h / 2 - (a.y + a.h / 2)) < Math.max(a.h, b.h)
    if (!sideBySide || !level) continue
    const need = wordsWidth(wire)
    if (b.x > a.x) {
      const gap = b.x - (a.x + a.w)
      if (gap < need) to.x = a.x + a.w + need
    } else {
      const gap = a.x - (b.x + b.w)
      if (gap < need) to.x = a.x - need - b.w
    }
  }
  return { ...focus, children: focus.children.map((c) => at.get(c.id) ?? c) }
}

/** Takes cards, wires and notes off a level, and any wire left with a loose end. */
export const remove = (focus: SketchCard, ids: string[]): SketchCard => {
  const gone = new Set(ids)
  const wires = focus.wires.filter((w) => !gone.has(w.id) && !gone.has(w.from) && !gone.has(w.to))
  const lost = new Set(focus.wires.filter((w) => !wires.includes(w)).map((w) => w.id))
  // A store's wire to a store it points at is drawn from its fields, so
  // taking the wire off lets those fields go, or the wire would come back.
  const letGo = focus.wires.filter((w) => gone.has(w.id) && w.kind === 'points at')
  const storesIn = (card: SketchCard | undefined): string[] =>
    card && isStore(card.kind) ? [card.name.trim(), ...card.children.flatMap(storesIn)] : []
  const unpoint = (card: SketchCard, names: Set<string>): SketchCard => ({
    ...card,
    ...(card.fields ? { fields: card.fields.map((f) => (names.has(f.pointsAt.trim()) ? { ...f, pointsAt: '' } : f)) } : {}),
    children: card.children.map((c) => (isStore(c.kind) ? unpoint(c, names) : c)),
  })
  const children = focus.children.map((c) => {
    const names = new Set(letGo.filter((w) => w.from === c.id).flatMap((w) => storesIn(focus.children.find((t) => t.id === w.to))))
    return names.size && isStore(c.kind) ? unpoint(c, names) : c
  })
  return {
    ...focus,
    children: children.filter((c) => !gone.has(c.id)).map((c) => withoutHubs(c, lost)),
    wires,
    notes: focus.notes.filter((n) => !gone.has(n.id)),
  }
}

/** What Copy holds: cards with everything drawn inside them, the wires
 *  between them, and notes. */
export type Clip = { cards: SketchCard[]; wires: SketchWire[]; notes: Note[] }

export const copyOf = (focus: SketchCard, ids: string[]): Clip => {
  const picked = new Set(ids)
  const cards = focus.children.filter((c) => picked.has(c.id))
  const held = new Set(cards.map((c) => c.id))
  return {
    cards,
    wires: focus.wires.filter((w) => held.has(w.from) && held.has(w.to)),
    notes: focus.notes.filter((n) => picked.has(n.id)),
  }
}

/** Makes the hubs named by the wires inside a card follow the wires they
 *  belong to, which have new ids. */
const renameHubs = (card: SketchCard, wires: Map<string, string>): SketchCard => {
  const name = (end: string): string => {
    const to = wires.get(wireOfHub(end))
    return to ? hubOf(to) : end
  }
  return { ...card, wires: card.wires.map((w) => ({ ...w, from: name(w.from), to: name(w.to) })) }
}

/** A card again, with fresh ids all the way down, so a copy never shares a
 *  wire or a mockup's place with the card it came from. */
const fresh = (card: SketchCard, renamed: Map<string, string>): SketchCard => {
  const id = newId()
  renamed.set(card.id, id)
  const children = card.children.map((child) => fresh(child, renamed))
  const wireNames = new Map<string, string>()
  const end = (at: string): string | undefined => (isHub(at) ? at : renamed.get(at))
  const wires = card.wires.flatMap((w) => {
    const from = end(w.from)
    const to = end(w.to)
    if (!from || !to) return []
    const copy = newId()
    wireNames.set(w.id, copy)
    return [{ ...w, id: copy, from, to }]
  })
  return {
    ...card,
    id,
    mockup: '',
    children: children.map((child) => renameHubs(child, wireNames)),
    wires,
    notes: card.notes.map((n) => ({ ...n, id: newId() })),
  }
}

/** Puts what Copy holds onto a level, moved along so it does not sit on top
 *  of what it was copied from, and hands back the new ids to pick. */
export const paste = (focus: SketchCard, clip: Clip, by = 32): [SketchCard, string[]] => {
  const renamed = new Map<string, string>()
  const cards = clip.cards.map((card) => {
    const copy = fresh(card, renamed)
    return { ...copy, x: (card.x ?? 0) + by, y: (card.y ?? 0) + by }
  })
  const wireNames = new Map<string, string>()
  const wires = clip.wires.flatMap((w) => {
    const from = renamed.get(w.from)
    const to = renamed.get(w.to)
    if (!from || !to) return []
    const copy = newId()
    wireNames.set(w.id, copy)
    // Its sentence and its bends go along with the cards, by as much.
    return [
      {
        ...w,
        id: copy,
        from,
        to,
        ...(w.x !== undefined && w.y !== undefined ? { x: w.x + by, y: w.y + by } : {}),
        ...(w.bends ? { bends: w.bends.map((p) => ({ x: p.x + by, y: p.y + by })) } : {}),
      },
    ]
  })
  // A wire that was not copied has no hub on the copy, so nothing can end there.
  const left = new Set(cards.flatMap((c) => c.wires.flatMap((w) => [w.from, w.to])).map(wireOfHub).filter((wire) => wire && !wireNames.has(wire)))
  const copies = cards.map((c) => withoutHubs(renameHubs(c, wireNames), left))
  const notes = clip.notes.map((n) => ({ ...n, id: newId(), x: n.x + by, y: n.y + by }))
  return [
    { ...focus, children: [...focus.children, ...copies], wires: [...focus.wires, ...wires], notes: [...focus.notes, ...notes] },
    [...cards.map((c) => c.id), ...notes.map((n) => n.id)],
  ]
}

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'across' | 'down'

/** Lines the picked cards up along one edge or centre, or spaces them evenly
 *  across or down, the way a diagram tool does. */
export const align = (focus: SketchCard, ids: string[], how: Alignment): SketchCard => {
  const boxes = focus.children
    .filter((c) => ids.includes(c.id) && c.x !== undefined && c.y !== undefined)
    .map((c) => ({ id: c.id, x: c.x!, y: c.y!, ...sizeOf(c) }))
  if (boxes.length < 2) return focus
  const left = Math.min(...boxes.map((b) => b.x))
  const right = Math.max(...boxes.map((b) => b.x + b.w))
  const top = Math.min(...boxes.map((b) => b.y))
  const bottom = Math.max(...boxes.map((b) => b.y + b.h))
  const moves: Arrangement = []
  if (how === 'across' || how === 'down') {
    const along = how === 'across' ? 'x' : 'y'
    const size = how === 'across' ? 'w' : 'h'
    const sorted = [...boxes].sort((a, b) => a[along] - b[along])
    const total = sorted.reduce((sum, b) => sum + b[size], 0)
    const span = (how === 'across' ? right - left : bottom - top) - total
    const gap = span / (sorted.length - 1)
    let at = how === 'across' ? left : top
    for (const b of sorted) {
      moves.push({ id: b.id, x: how === 'across' ? at : b.x, y: how === 'down' ? at : b.y })
      at += b[size] + gap
    }
  } else
    for (const b of boxes)
      moves.push({
        id: b.id,
        x: how === 'left' ? left : how === 'right' ? right - b.w : how === 'center' ? (left + right) / 2 - b.w / 2 : b.x,
        y: how === 'top' ? top : how === 'bottom' ? bottom - b.h : how === 'middle' ? (top + bottom) / 2 - b.h / 2 : b.y,
      })
  return moveThings(focus, moves)
}

/** A card's kinds that only mean something at its own level, which it lets go
 *  of when it moves down one; a type a person named stays. */
const kindAfterMoving = (card: SketchCard, to: Level): string => {
  const known = (level: Level) => [...kindsAt[level], ...(kindsInCode[level] ?? [])]
  return known(card.level).includes(card.kind) && !known(to).includes(card.kind) ? 'card' : card.kind
}

/** The card, and everything drawn inside it, a level further in. */
const oneLevelIn = (card: SketchCard): SketchCard => {
  const level = levelInside[card.level]
  return { ...card, level, kind: kindAfterMoving(card, level), children: card.children.map(oneLevelIn) }
}

const deepest = (card: SketchCard): Level =>
  card.children.length ? card.children.map(deepest).reduce((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a)) : card.level
const order: Level[] = ['project', 'system', 'container', 'component', 'code']

/** Whether a card can be put inside another on its level: into a software
 *  system, or a container that is not a database, as long as nothing drawn
 *  inside the card would end up in code, where nothing is drawn. */
export const canGoInside = (card: SketchCard | undefined, into: SketchCard | undefined): boolean => {
  if (!card || !into || card.id === into.id || card.level !== into.level) return false
  if (card.kind === 'person') return false
  const holds = into.level === 'system' ? into.kind === 'software system' : into.level === 'container' && !keepsThings(into.kind) && !isStore(into.kind)
  if (!holds) return false
  return levelInside[deepest(card)] !== 'code'
}

/** Puts a card inside another on the same level, a level further in. Each wire
 *  it had to another card now meets the card it went into, and runs on from
 *  that card's border to it, by a hub (ADR 0014). A wire it had to the card it
 *  went into is now drawn inside, to whatever that wire reached there. */
export const moveInside = (focus: SketchCard, id: string, intoId: string): SketchCard => {
  const card = focus.children.find((c) => c.id === id)
  const into = focus.children.find((c) => c.id === intoId)
  if (!card || !into || !canGoInside(card, into)) return focus
  const touching = focus.wires.filter((w) => w.from === id || w.to === id)
  const between = touching.filter((w) => w.from === intoId || w.to === intoId)
  const outward = touching.filter((w) => !between.includes(w))
  const kept = focus.wires.filter((w) => !touching.includes(w))
  /** For each wire the card had, the wire its own hub now belongs to. */
  const hubNow = new Map<string, string>()

  const outer: SketchWire[] = [...kept]
  const inner: SketchWire[] = []
  for (const w of outward) {
    const from = w.from === id ? intoId : w.from
    const to = w.to === id ? intoId : w.to
    // Laid out afresh between its new ends, where a person put it no longer fits.
    const { sides: _s, along: _a, bends: _b, x: _x, y: _y, ...plain } = w
    const at = outer.findIndex((o) => o.from === from && o.to === to && o.kind === w.kind)
    const same = outer[at]
    const meets = same ?? { ...plain, from, to }
    if (!same) outer.push(meets)
    else if (w.words && !same.words.split('; ').includes(w.words)) outer[at] = { ...same, words: same.words ? `${same.words}; ${w.words}` : w.words }
    const runOn: SketchWire = { id: newId(), from: w.from === id ? id : hubOf(meets.id), to: w.to === id ? id : hubOf(meets.id), kind: w.kind, words: '' }
    inner.push(runOn)
    hubNow.set(w.id, runOn.id)
  }

  // What a wire to the card it went into reached inside, it now reaches itself.
  const reached = new Set<string>()
  const direct: SketchWire[] = []
  for (const w of between) {
    const hub = hubOf(w.id)
    const at = into.wires.filter((x) => x.from === hub || x.to === hub)
    for (const x of at) {
      reached.add(x.id)
      direct.push({ ...x, from: x.from === hub ? id : x.from, to: x.to === hub ? id : x.to, words: x.words || w.words })
    }
    hubNow.set(w.id, direct.find((d) => at.some((x) => x.id === d.id))?.id ?? '')
  }

  // The card's own hubs follow its wires to where they run now.
  const rehub = (end: string): string => {
    const was = wireOfHub(end)
    if (!was || !hubNow.has(was)) return end
    const now = hubNow.get(was)!
    return now ? hubOf(now) : ''
  }
  const wiresInside = card.wires.flatMap((w) => {
    const from = rehub(w.from)
    const to = rehub(w.to)
    return from && to ? [{ ...w, from, to }] : []
  })
  const lost = new Set(card.wires.filter((w) => !wiresInside.some((x) => x.id === w.id)).map((w) => w.id))
  const { x: _cx, y: _cy, ...unplaced } = card
  const moved = oneLevelIn({ ...unplaced, wires: wiresInside, children: card.children.map((c) => withoutHubs(c, lost)) })

  const holder: SketchCard = {
    ...into,
    children: [...into.children, moved],
    wires: [...into.wires.filter((x) => !reached.has(x.id)), ...direct, ...inner],
  }
  return {
    ...focus,
    children: focus.children.filter((c) => c.id !== id).map((c) => (c.id === intoId ? holder : c)),
    wires: outer,
  }
}
