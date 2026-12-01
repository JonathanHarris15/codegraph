// codegraph: test page canvas
import { describe, expect, it } from 'vitest'
import { layOut, lightsOf, type Lifecycle } from '../src/ui/components/ontology-map/entity.js'

/** Wardrobe's garment, as its term writes it (ADR 0043). */
const GARMENT: Lifecycle = {
  field: 'status',
  statuses: [
    { name: 'cutting', says: '', end: false },
    { name: 'tagging', says: '', end: false },
    { name: 'failed', says: '', end: false },
    { name: 'staged', says: '', end: false },
    { name: 'merged', says: '', end: true },
  ],
  moves: [
    { name: 'addPhotoGarment', from: ['new'], to: ['cutting'] },
    { name: 'addUploadedGarment', from: ['new'], to: ['tagging'] },
    { name: 'saveCutout', from: ['cutting'], to: ['tagging'] },
    { name: 'saveTags', from: ['tagging'], to: ['staged'] },
    { name: 'markFailed', from: ['cutting', 'tagging'], to: ['failed'] },
    { name: 'sendBackToTagging', from: ['failed', 'staged'], to: ['tagging', 'cutting'] },
    { name: 'mergeDuplicate', from: ['staged'], to: ['merged'] },
  ],
}

const words = (name: string): string[] => (name === 'markFailed' ? ['cut-garment, tag-garment', '› cutting, tagging'] : ['wardrobe-api › add-garment'])

describe('laying a lifecycle out round its entity', () => {
  const laid = layOut(GARMENT, words, () => true)
  const at = (name: string) => laid.statuses.find((s) => s.name === name)!

  it('puts each status in a row by how many moves it is from new', () => {
    expect(at('new').y).toBe(0)
    expect(at('cutting').y).toBe(at('tagging').y)
    expect(at('staged').y).toBe(at('failed').y)
    expect(at('merged').y).toBeGreaterThan(at('staged').y)
    expect(at('merged').end).toBe(true)
  })

  it('keeps every move clear of every other move and of every status', () => {
    const boxes = laid.moves.map((m) => ({ name: m.name, l: m.x - m.w / 2, r: m.x + m.w / 2, t: m.y - m.h / 2, b: m.y + m.h / 2 }))
    for (const a of boxes) {
      // Not only apart, but with room between them.
      for (const b of boxes) if (a !== b) expect(a.r + 40 <= b.l || b.r + 40 <= a.l || a.b + 40 <= b.t || b.b + 40 <= a.t, `${a.name} and ${b.name} are crammed together`).toBe(true)
      for (const s of laid.statuses) expect(s.x < a.l || s.x > a.r || s.y < a.t || s.y > a.b, `${a.name} covers ${s.name}`).toBe(true)
    }
  })

  it('puts the entity itself above where its records start, and holds everything in its bounds', () => {
    expect(laid.hub).toEqual({ x: at('new').x, y: expect.any(Number) })
    expect(laid.hub.y).toBeLessThan(Math.min(...laid.moves.map((m) => m.y - m.h / 2)))
    const { x, y, w, h } = laid.bounds
    for (const m of laid.moves) expect(m.x - m.w / 2 >= x && m.x + m.w / 2 <= x + w && m.y - m.h / 2 >= y && m.y + m.h / 2 <= y + h).toBe(true)
  })
})

describe('what a pick lights', () => {
  const entity = {
    term: 'Garment',
    store: 'store:db:garments',
    keeper: 'api:module:garments-manager',
    field: 'status',
    statuses: GARMENT.statuses,
    moves: [
      { name: 'saveTags', from: ['tagging'], to: ['staged'], at: { file: 'g.ts', line: 1 }, features: ['api:feature:tagging'], triggers: ['api:trigger:tag-garment'], pages: [] },
      { name: 'mergeDuplicate', from: ['staged'], to: ['merged'], at: null, features: [], triggers: [], pages: [] },
    ],
    readers: [],
    compared: [],
  }

  it('lights a move, the statuses it joins and the cards it runs through', () => {
    expect([...lightsOf({ kind: 'move', name: 'saveTags' }, GARMENT, entity)].sort()).toEqual([
      'card:api:feature:tagging',
      'card:api:module:garments-manager',
      'card:api:trigger:tag-garment',
      'card:store:db:garments',
      'move:saveTags',
      'status:staged',
      'status:tagging',
    ])
  })

  it('lights every move in and out of a status, and the moves a card sets off', () => {
    expect([...lightsOf({ kind: 'status', name: 'merged' }, GARMENT, entity)].sort()).toEqual(['move:mergeDuplicate', 'status:merged', 'status:staged'])
    expect(lightsOf({ kind: 'card', name: 'api:trigger:tag-garment' }, GARMENT, entity).has('move:saveTags')).toBe(true)
  })
})
