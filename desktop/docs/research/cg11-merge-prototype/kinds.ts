// codegraph: tooling
// Each codegraph file kind, taken apart into items by id and put back.
import { Document, isScalar, isSeq, parse, visit } from 'yaml'
import type { Items, Rule, Clash } from './merge.ts'
import { writeTerm } from '/Users/jono1505/dev/Codegraph/desktop/src/modules/reader/ontology.ts'

type Any = Record<string, any>

// --- sketch (sketch.json) ---------------------------------------------------
// card:<id>  wire:<id>  note:<id> (legacy)  layer:<id>  ann:<id>  sketch (its own fields)
export const sketchItems = (s: Any): Items => {
  const items: Items = new Map()
  const { root, layers, updatedAt, ...meta } = s
  items.set('sketch', meta)
  const walk = (c: Any, parent: string | null) => {
    const { children, wires, notes, ...card } = c
    items.set(`card:${c.id}`, { ...card, parent })
    for (const w of wires) items.set(`wire:${w.id}`, { ...w, in: c.id })
    for (const n of notes ?? []) items.set(`note:${n.id}`, { ...n, in: c.id })
    for (const k of children) walk(k, c.id)
  }
  walk(root, null)
  for (const l of layers ?? []) {
    const { items: anns, ...layer } = l
    items.set(`layer:${l.id}`, layer)
    for (const a of anns) items.set(`ann:${a.id}`, { ...a, layer: l.id })
  }
  return items
}
export const sketchRule = (id: string): Rule => (id === 'sketch' || /^(card|wire|note|layer|ann):/.test(id) ? { kind: 'fields' } : { kind: 'atom' })

export const sketchFrom = (items: Items, updatedAt: string): Any => {
  const get = (p: string) => [...items].filter(([k]) => k.startsWith(p)).map(([, v]) => v as Any)
  const cards = get('card:'), wires = get('wire:'), notes = get('note:')
  const build = (c: Any): Any => {
    const { parent, ...card } = c
    return {
      ...card,
      children: cards.filter((k) => k.parent === c.id).map(build),
      wires: wires.filter((w) => w.in === c.id).map(({ in: _, ...w }) => w),
      notes: notes.filter((n) => n.in === c.id).map(({ in: _, ...n }) => n),
    }
  }
  const root = cards.find((c) => c.parent === null)
  const layers = get('layer:').map((l) => ({ ...l, items: get('ann:').filter((a) => a.layer === l.id).map(({ layer: _, ...a }) => a) }))
  return { ...(items.get('sketch') as Any), updatedAt, root: root && build(root), ...(layers.length ? { layers } : {}) }
}

/** What a clean item merge can still break: ends that point at removed things. */
export const sketchBreaks = (items: Items): Clash[] => {
  const has = (id: string) => items.has(`card:${id}`) || (id.startsWith('hub:') && items.has(`wire:${id.slice(4)}`))
  const out: Clash[] = []
  for (const [id, v] of items) {
    const x = v as Any
    if (id.startsWith('card:') && x.parent !== null && !items.has(`card:${x.parent}`)) out.push({ item: id, base: null, ours: x.parent, theirs: null, why: 'its parent card was removed on the other side' })
    if (id.startsWith('wire:')) for (const end of [x.from, x.to]) if (!has(end)) out.push({ item: id, base: null, ours: end, theirs: null, why: `wire end ${end} was removed on the other side` })
    if (id.startsWith('ann:')) {
      for (const end of [x.from, x.to, x.near]) if (end?.card && !items.has(`card:${end.card}`)) out.push({ item: id, base: null, ours: end.card, theirs: null, why: 'note is pinned to a card removed on the other side' })
      if (!items.has(`layer:${x.layer}`)) out.push({ item: id, base: null, ours: x.layer, theirs: null, why: 'its layer was removed on the other side' })
    }
  }
  return out
}

// --- arrangement (spots) ----------------------------------------------------
// spot:<card id> | spot:<wire key from>to>kind or wire id> | spot:room:<card id>
export const arrangementItems = (f: Any): Items => new Map(f.spots.map((s: Any) => [`spot:${s.id}`, s]))
export const arrangementFrom = (items: Items): Any => ({ spots: [...items.values()] })

// --- map notes (annotations file) ------------------------------------------
export const annotationItems = (f: Any): Items => sketchItems({ root: { id: '_', children: [], wires: [], notes: [] }, layers: f.layers })

// --- term (codegraph/terms/*.md) ---------------------------------------------
const HEAD = /^---\n([\s\S]*?)\n---[ \t]*(\n|$)/
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v])

export const termItems = (text: string): Items => {
  const m = text.match(HEAD)!
  const h = (parse(m[1]!) ?? {}) as Any
  const items: Items = new Map()
  items.set('term', h.term)
  if (h.store) items.set('store', h.store)
  for (const p of list(h['points at']) as Any[]) items.set(`points at:${p.term}`, { 'how many': p['how many'], ...(p.says ? { says: p.says } : {}) })
  if (h.lifecycle) {
    items.set('lifecycle.field', h.lifecycle.field)
    for (const [k, v] of Object.entries(h.lifecycle.statuses ?? {})) items.set(`lifecycle.status:${k}`, v)
    items.set('lifecycle.ends', list(h.lifecycle.ends))
    for (const [k, v] of Object.entries(h.lifecycle.moves ?? {})) items.set(`lifecycle.move:${k}`, v)
  }
  items.set('avoid', list(h.avoid))
  items.set('settled by', list(h['settled by']))
  for (const k of Object.keys(h)) if (!['term', 'store', 'points at', 'lifecycle', 'avoid', 'settled by'].includes(k)) items.set(`head:${k}`, h[k])
  items.set('says', text.slice(m[0].length).trim())
  return items
}
export const termRule = (grain: 'whole' | 'paragraph' | 'sentence') => (id: string): Rule =>
  ['avoid', 'settled by', 'lifecycle.ends'].includes(id) ? { kind: 'set' } : id === 'says' ? { kind: 'prose', grain } : id.startsWith('points at:') ? { kind: 'fields' } : { kind: 'atom' }

export const termFrom = (items: Items): string => {
  const pick = (p: string) => [...items].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v] as [string, any])
  const statuses = pick('lifecycle.status:'), ends = (items.get('lifecycle.ends') as string[]) ?? []
  return writeTerm({
    name: items.get('term') as string,
    says: items.get('says') as string,
    store: (items.get('store') as string) ?? '',
    pointsAt: pick('points at:').map(([term, v]) => ({ term, howMany: v['how many'], says: v.says ?? '' })),
    avoid: (items.get('avoid') as string[]).map(String),
    settledBy: (items.get('settled by') as number[]).map(Number),
    lifecycle: items.has('lifecycle.field')
      ? {
          field: items.get('lifecycle.field') as string,
          statuses: statuses.map(([name, says]) => ({ name, says, end: ends.includes(name) })),
          moves: pick('lifecycle.move:').map(([name, w]) => {
            const [f, t] = String(w).split('->')
            return { name, from: f!.split(',').map((s) => s.trim()), to: t!.split(',').map((s) => s.trim()) }
          }),
        }
      : null,
  })
}

// --- ADR (codegraph/adr/*.md) -----------------------------------------------
// head:<key> per front-matter key (lists as sets), title, section:<heading> as prose
const ADR_SETS = ['deciders', 'related', 'replaces', 'terms', 'rules']
export const adrItems = (text: string): Items => {
  const m = text.match(HEAD)!
  const h = (parse(m[1]!) ?? {}) as Any
  const items: Items = new Map()
  for (const [k, v] of Object.entries(h)) items.set(`head:${k}`, ADR_SETS.includes(k) ? list(v) : v)
  const body = text.slice(m[0].length)
  const lines = body.split('\n')
  let at = 'preamble', under: string[] = [], fence: string | null = null
  const close = () => items.set(`section:${at}`, under.join('\n').trim())
  for (const line of lines) {
    const marks = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if (marks) fence = fence === null ? marks : marks.startsWith(fence) ? null : fence
    const title = fence === null && line.match(/^#\s+(.*)$/)
    const sec = fence === null && !marks && line.match(/^##[ \t]+(.*)$/)
    if (title && at === 'preamble' && !under.join('').trim()) { items.set('title', title[1]); continue }
    if (sec) { close(); at = sec[1]!.trim(); under = [] } else under.push(line)
  }
  close()
  if (items.get('section:preamble') === '') items.delete('section:preamble')
  return items
}
export const adrRule = (grain: 'whole' | 'paragraph' | 'sentence') => (id: string): Rule =>
  id.startsWith('section:') ? { kind: 'prose', grain } : ADR_SETS.includes(id.slice(5)) && id.startsWith('head:') ? { kind: 'set' } : { kind: 'atom' }

export const adrFrom = (items: Items): string => {
  const doc = new Document(Object.fromEntries([...items].filter(([k]) => k.startsWith('head:')).map(([k, v]) => [k.slice(5), v])))
  visit(doc, { Seq(_, seq) { if (isSeq(seq) && seq.items.every((i) => isScalar(i))) seq.flow = true } })
  const head = doc.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd()
  const secs = [...items].filter(([k]) => k.startsWith('section:') && k !== 'section:preamble')
  return `---\n${head}\n---\n# ${items.get('title')}\n\n${secs.map(([k, v]) => `## ${k.slice(8)}\n\n${v}${v ? '\n' : ''}`).join('\n')}`
}
