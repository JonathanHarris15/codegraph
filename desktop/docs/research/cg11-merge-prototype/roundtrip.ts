// codegraph: tooling
// Do the items hold everything? Take every real term, ADR, sketch and
// arrangement apart and put it back; and see what the check's own parser
// (readAdr/readTerm then writeAdr/writeTerm) would lose if a merge went through it.
import { readdirSync, readFileSync } from 'node:fs'
import { adrFrom, adrItems, arrangementFrom, arrangementItems, sketchFrom, sketchItems, termFrom, termItems } from './kinds.ts'
import { same } from './merge.ts'
import { readAdr, readTerm, writeAdr, writeTerm } from '/Users/jono1505/dev/Codegraph/desktop/src/modules/reader/ontology.ts'

const F = new URL('./fixtures/', import.meta.url).pathname
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

let ok = 0, bad: string[] = []
for (const f of readdirSync(F + 'terms')) {
  const text = readFileSync(F + 'terms/' + f, 'utf8')
  ;(termFrom(termItems(text)) === text ? ok++ : bad.push(f))
}
console.log(`terms: ${ok} round-trip byte for byte through items; differ: ${bad.length} ${bad.slice(0, 5).join(', ')}`)

ok = 0; bad = []
let semantic = 0
for (const f of readdirSync(F + 'adr')) {
  const text = readFileSync(F + 'adr/' + f, 'utf8')
  const back = adrFrom(adrItems(text))
  if (back === text) ok++
  else { bad.push(f); if (same(adrItems(back), adrItems(text))) semantic++ }
}
console.log(`ADRs: ${ok} byte for byte; ${bad.length} differ (${semantic} of them same items, only whitespace/yaml style): ${bad.slice(0, 4).join(', ')}`)

// The check's parser as a merge model: what does it lose?
let lost = 0
const losses: string[] = []
for (const f of readdirSync(F + 'adr')) {
  const text = readFileSync(F + 'adr/' + f, 'utf8')
  const adr = readAdr('codegraph/adr/' + f, text, [])
  const back = writeAdr(adr)
  const bullets = (t: string) => (t.match(/^## Consequences\n([\s\S]*?)(?=^## )/m)?.[1] ?? '').split('\n').filter((l) => /^\s*-\s+\*\*/.test(l)).length
  const before = bullets(text), after = bullets(back)
  if (after < before) { lost++; losses.push(`${f.slice(0, 4)} ${before}->${after}`) }
}
console.log(`readAdr->writeAdr drops Consequences bullets in ${lost} ADRs (e.g. ${losses.slice(0, 4).join(', ')}) — repeated "Bad"/"Follow-up work" keep only the first`)
let tlost = 0
for (const f of readdirSync(F + 'terms')) {
  const text = readFileSync(F + 'terms/' + f, 'utf8')
  if (writeTerm(readTerm('codegraph/terms/' + f, text, [])) !== text) tlost++
}
console.log(`readTerm->writeTerm changes ${tlost} terms' text`)

for (const f of ['sketch-small.json', 'sketch-big.json']) {
  const s = JSON.parse(readFileSync(F + f, 'utf8'))
  const back = sketchFrom(sketchItems(s), s.updatedAt)
  console.log(`${f}: ${sketchItems(s).size} items; round-trip equal: ${same(back, s)}`)
}
const a = JSON.parse(readFileSync(F + 'arrangement.json', 'utf8'))
console.log(`arrangement: ${arrangementItems(a).size} spots, ids unique: ${new Set(a.spots.map((s: any) => s.id)).size === a.spots.length}; extra keys not items: ${Object.keys(a).filter((k) => k !== 'spots').join(', ') || 'none'}; round-trip equal: ${same(arrangementFrom(arrangementItems(a)).spots, a.spots)}`)
