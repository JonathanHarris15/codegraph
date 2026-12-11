// codegraph: tooling
// Scenarios over real files. Each prints what landed and what clashed.
import { readFileSync, readdirSync } from 'node:fs'
import * as K from './kinds.ts'
import { mergeItems, pendingOf, replay, same, type Items, type Rule, type Merged } from './merge.ts'

const F = new URL('./fixtures/', import.meta.url).pathname
const json = (f: string) => JSON.parse(readFileSync(F + f, 'utf8'))
const clone = <T>(x: T): T => structuredClone(x)
let failed = 0
const expect = (what: string, ok: boolean) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++ }
const show = (m: Merged) => m.clashes.forEach((c) => console.log(`    clash ${c.item}: ${c.why}${typeof c.ours === 'string' && c.ours.length < 90 ? ` (ours "${c.ours}" / theirs "${c.theirs}")` : ''}`))
const edit = (items: Items, id: string, f: (v: any) => any) => { items.set(id, f(clone(items.get(id)))); return items }

// ---------------------------------------------------------------------------
console.log('\n1. Sketch (real 85 KB sketch, 38 cards, 49 wires, 7 annotations)')
const sk = json('sketch-big.json')
const B = K.sketchItems(sk)
const cards = [...B.keys()].filter((k) => k.startsWith('card:') && (B.get(k) as any).parent !== null)
const [c1, c2, c3, c4, c5] = cards
const wired = new Set([...B].filter(([k]) => k.startsWith('wire:')).flatMap(([, w]: any) => [w.from, w.to]))
const leaf = cards.find((c) => !wired.has(c.slice(5)) && ![...B.values()].some((v: any) => v.parent === c.slice(5)) && c !== c1 && c !== c2 && c !== c3 && c !== c4 && c !== c5)!
const ann = [...B.keys()].find((k) => k.startsWith('ann:'))!
const O = new Map(B), T = new Map(B)
edit(O, c1!, (v) => ({ ...v, name: 'Billing (ours)' }))            // same card, different fields
edit(T, c1!, (v) => ({ ...v, says: 'Takes payments (theirs)' }))
edit(O, c2!, (v) => ({ ...v, x: (v.x ?? 0) + 200 }))                // different cards
edit(T, c3!, (v) => ({ ...v, name: 'Renamed by them' }))
edit(O, c4!, (v) => ({ ...v, name: 'Ledger' }))                     // same field, both: clash
edit(T, c4!, (v) => ({ ...v, name: 'Accounts' }))
O.delete(c5!); edit(T, c5!, (v) => ({ ...v, says: 'they wrote this' })) // remove vs change
T.delete(ann)                                                        // they remove a note
T.delete(leaf)                                                       // they remove a card...
O.set('wire:new-1', { id: 'new-1', from: c2!.slice(5), to: leaf.slice(5), kind: 'calls', words: 'asks', in: (B.get(c2!) as any).parent }) // ...we wire to it
let m = mergeItems(B, O, T, K.sketchRule)
const out = K.sketchFrom(m.items, 'later')
show(m)
const breaks = K.sketchBreaks(m.items)
breaks.forEach((c) => console.log(`    broken ${c.item}: ${c.why}`))
expect('name (ours) and says (theirs) on one card both land', (m.items.get(c1!) as any).name === 'Billing (ours)' && (m.items.get(c1!) as any).says === 'Takes payments (theirs)')
expect('moves/renames on different cards both land', (m.items.get(c3!) as any).name === 'Renamed by them' && (m.items.get(c2!) as any).x === ((B.get(c2!) as any).x ?? 0) + 200)
expect('same field on same card clashes', m.clashes.some((c) => c.item === `${c4}.name`))
expect('removed vs changed clashes', m.clashes.some((c) => c.item === c5))
expect('removed note stays removed', !m.items.has(ann))
expect('clean item merge can still leave a dangling wire -> needs a check pass', breaks.some((b) => b.item === 'wire:new-1'))
expect('merged sketch rebuilds as a tree', !!out.root && out.root.children.length > 0)

console.log('\n1b. Both sides make the fixed-id "agent" layer (sketches use ids like "agent", "notes-<id>")')
const base0 = new Map([...B].filter(([k, v]: any) => !(k.startsWith('ann:') && v.layer === 'agent') && k !== 'layer:agent'))
const Oa = new Map(base0).set('layer:agent', { id: 'agent', name: 'Agent', shown: true, snaps: false }).set('ann:a1', { id: 'a1', layer: 'agent', text: 'ours' })
const Ta = new Map(base0).set('layer:agent', { id: 'agent', name: 'Agent', shown: true, snaps: false }).set('ann:t1', { id: 't1', layer: 'agent', text: 'theirs' })
m = mergeItems(base0, Oa, Ta, K.sketchRule)
expect('both agents\' notes land in one layer, no clash', m.clashes.length === 0 && m.items.has('ann:a1') && m.items.has('ann:t1'))

// ---------------------------------------------------------------------------
console.log('\n2. Map arrangement (real file, 33 spots): spot by spot vs whole (ADR 0019)')
const ar = json('arrangement.json')
const AB = K.arrangementItems(ar)
const sp = [...AB.keys()]
const AO = new Map(AB), AT = new Map(AB)
edit(AO, sp[0]!, (v) => ({ ...v, x: v.x + 100 }))
edit(AT, sp[1]!, (v) => ({ ...v, y: v.y + 100 }))
edit(AO, sp[2]!, (v) => ({ ...v, x: 0, y: 0 }))
edit(AT, sp[2]!, (v) => ({ ...v, x: 999, y: 999 }))
m = mergeItems(AB, AO, AT, () => ({ kind: 'atom' }))
show(m)
expect('per spot: both sides\' moves of different cards land', (m.items.get(sp[0]!) as any).x === (AB.get(sp[0]!) as any).x + 100 && (m.items.get(sp[1]!) as any).y === (AB.get(sp[1]!) as any).y + 100)
expect('per spot: one card moved on both sides is the only clash', m.clashes.length === 1)
const whole = AT // "take whole from side last worked on" = theirs
expect('whole (ADR 0019): our move of spot 0 is lost', same(whole.get(sp[0]!), AB.get(sp[0]!)))
m = mergeItems(AB, AO, AT, () => ({ kind: 'take', side: 'theirs' }))
expect('per spot, clash settled by last-worked side without asking: 0 clashes, both moves kept', m.clashes.length === 0 && (m.items.get(sp[0]!) as any).x === (AB.get(sp[0]!) as any).x + 100)

// ---------------------------------------------------------------------------
console.log('\n3. Map notes: three-way vs "added together, none dropped" (ADR 0019)')
const nb = K.annotationItems({ layers: [{ id: 'L', name: 'Annotations', shown: true, snaps: true, items: [{ id: 'n1', at: '', kind: 'sticky', x: 0, y: 0, w: 1, h: 1, text: 'old', color: '' }, { id: 'n2', at: '', kind: 'text', x: 5, y: 5, w: 1, h: 1, text: 'keep', color: '' }] }] })
const no = new Map(nb); no.delete('ann:n1')
const nt = new Map(nb).set('ann:n3', { id: 'n3', layer: 'L', text: 'new on branch' })
m = mergeItems(nb, no, nt, K.sketchRule)
const union = new Set([...no.keys(), ...nt.keys()])
expect('three-way: n1 stays removed, n3 added', !m.items.has('ann:n1') && m.items.has('ann:n3'))
expect('union (0019 as written): n1 comes back', union.has('ann:n1'))

// ---------------------------------------------------------------------------
console.log('\n4. Term (real codegraph/terms/arrangement.md)')
const tt = readFileSync(F + 'terms/arrangement.md', 'utf8')
const TB = K.termItems(tt)
const TO = new Map(TB), TT = new Map(TB)
TO.set('avoid', ['layout', 'positions', 'coordinates', 'placement']) // drop pins, add placement
TT.set('avoid', ['layout', 'positions', 'coordinates', 'pins', 'spots'])
TT.set('settled by', [19])
TO.set('says', (TB.get('says') as string).replace('Where a person has moved', 'Where someone has moved'))
TT.set('says', (TB.get('says') as string).replace(/A\ssketch holds its own\./, 'A sketch keeps its own.'))
for (const grain of ['paragraph', 'sentence'] as const) {
  m = mergeItems(TB, TO, TT, K.termRule(grain))
  console.log(`  [${grain}]`); show(m)
  expect(`avoid merges as a set: ${JSON.stringify(m.items.get('avoid'))}`, same(m.items.get('avoid'), ['layout', 'positions', 'coordinates', 'placement', 'spots']))
  expect(`definition: edits to sentence 1 and the last sentence ${grain === 'sentence' ? 'both land' : 'clash (one paragraph)'}`, grain === 'sentence' ? m.clashes.length === 0 : m.clashes.length === 1)
}
console.log('  merged term:\n' + K.termFrom(mergeItems(TB, TO, TT, K.termRule('sentence')).items).split('\n').map((l) => '    | ' + l).join('\n'))
const paras = readdirSync(F + 'terms').map((f) => (K.termItems(readFileSync(F + 'terms/' + f, 'utf8')).get('says') as string).split(/\n\s*\n/).length)
console.log(`  real terms: ${paras.filter((n) => n === 1).length} of ${paras.length} have a one-paragraph definition`)

// ---------------------------------------------------------------------------
console.log('\n5. ADR (real 0046, Decision has ### parts and bullets)')
const at = readFileSync(F + 'adr/0046-live-work-happens-in-a-call-its-host-commits.md', 'utf8')
const DB = K.adrItems(at)
const DO = new Map(DB), DT = new Map(DB)
const dec = DB.get('section:Decision') as string
DO.set('section:Decision', dec.replace('- Working alone is a call of one, with yourself as host.', '- Working alone is a call of one, hosted by you.'))
DT.set('section:Decision', dec.replace('- Held works as now: one member at a time', '- Held works as before: one member at a time'))
DO.set('head:related', [...(DB.get('head:related') as string[]), 'ADR 0049'])
DT.set('head:status', 'replaced')
for (const grain of ['whole', 'paragraph'] as const) {
  m = mergeItems(DB, DO, DT, K.adrRule(grain))
  console.log(`  [${grain}]`); show(m)
  expect(`two bullets in Decision edited apart: ${grain === 'whole' ? 'clash' : 'both land'}`, grain === 'whole' ? m.clashes.length === 1 : m.clashes.length === 0)
}
expect('head: related gains 0049 and status changes, both land', (m.items.get('head:related') as string[]).includes('ADR 0049') && m.items.get('head:status') === 'replaced')
DT.set('section:Decision', dec.replace('- Working alone is a call of one, with yourself as host.', '- Working alone is still a call.'))
m = mergeItems(DB, DO, DT, K.adrRule('paragraph'))
show(m)
expect('same bullet rewritten on both sides clashes, at paragraph grain', m.clashes.length === 1)
// two branches each write ADR 49
const n49 = (title: string) => `---\nadr: 49\nstatus: proposed\n---\n# 49. ${title}\n\n## Context\n\nx\n`
const byNum = (files: string[]) => new Map(files.map((f) => [`adr:${K.adrItems(f).get('head:adr')}`, f]))
m = mergeItems(new Map(), byNum([n49('Ours')]), byNum([n49('Theirs')]), () => ({ kind: 'atom' }))
expect('two new ADR 49s with different files: by number they clash (git by path would keep both as 49)', m.clashes.length === 1)

// ---------------------------------------------------------------------------
console.log('\n6. Catch-up (ADR 0046): pending = diff(start -> call); replay onto moved branch == merge(start, call, head)')
const cases: [string, Items, Items, Items, (id: string) => Rule][] = [
  ['sketch', B, O, T, K.sketchRule],
  ['arrangement', AB, AO, AT, () => ({ kind: 'atom' })],
  ['term', TB, TO, TT, K.termRule('sentence')],
  ['adr', DB, DO, DT, K.adrRule('paragraph')],
]
for (const [name, start, call, head, rule] of cases) {
  const pending = pendingOf(start, call)
  const r = replay(start, head, pending, rule)
  const g = mergeItems(start, call, head, rule)
  const eq = same(Object.fromEntries([...r.items].sort()), Object.fromEntries([...g.items].sort())) && same(r.clashes, g.clashes)
  const after = pendingOf(head, r.items)
  expect(`${name}: ${pending.size} pending items replayed == three-way merge (${r.clashes.length} clash); pending after catch-up: ${after.size}`, eq)
}
// pending made identical on the branch drops out
const P = new Map([[c3!, T.get(c3!)]])
const r = replay(B, T, P, K.sketchRule)
expect('a pending change the branch already made drops out of pending', pendingOf(T, r.items).size === 0 && r.clashes.length === 0)

console.log(failed ? `\n${failed} FAILED` : '\nall held')
