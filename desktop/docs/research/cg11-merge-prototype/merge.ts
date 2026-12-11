// codegraph: tooling
// Throwaway prototype for CG-11: a three-way merge of codegraph's own files,
// item by item by id. Generic core: values, sets, prose, and item maps.

export type Clash = { item: string; base: unknown; ours: unknown; theirs: unknown; why: string }
export type Items = Map<string, unknown>
export type Merged = { items: Items; clashes: Clash[] }

export const same = (a: unknown, b: unknown): boolean => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b))
const sortKeys = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as any)[k])])) : v
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** How one item merges when both sides changed it. */
export type Rule =
  | { kind: 'atom' } // whole value; both changed -> clash
  | { kind: 'fields' } // object; merge property by property, clash per property
  | { kind: 'set' } // list with no order or repeats; never clashes
  | { kind: 'prose'; grain: 'whole' | 'paragraph' | 'sentence' } // diff3 over blocks
  | { kind: 'take'; side: 'ours' | 'theirs' } // settle without asking

/** Set: keep x if both have it, or if it is new on either side. */
export const mergeSet = (b: unknown[] = [], o: unknown[] = [], t: unknown[] = []): unknown[] => {
  const k = (x: unknown) => JSON.stringify(x)
  const B = new Set(b.map(k)), O = new Set(o.map(k)), T = new Set(t.map(k))
  const out: unknown[] = []
  for (const x of [...o, ...t]) {
    const key = k(x)
    if (out.some((y) => k(y) === key)) continue
    if ((O.has(key) && T.has(key)) || !B.has(key)) out.push(x)
  }
  return out
}

// --- prose -----------------------------------------------------------------

/** Paragraph = a block between blank lines, and each list item on its own. */
export const blocks = (text: string, grain: 'whole' | 'paragraph' | 'sentence'): string[] => {
  if (grain === 'whole') return [text]
  const paras: string[] = []
  let cur: string[] = []
  const flush = () => { if (cur.length) paras.push(cur.join('\n')); cur = [] }
  for (const line of text.split('\n')) {
    if (!line.trim()) { flush(); continue }
    if (/^\s*([-*]|\d+\.)\s/.test(line) && cur.length) flush()
    if (/^#{1,6}\s/.test(line)) { flush(); paras.push(line); continue }
    cur.push(line)
  }
  flush()
  if (grain === 'paragraph') return paras
  return paras.flatMap((p, i) => [...p.split(/(?<=[.!?])\s+/), ...(i < paras.length - 1 ? ['¶'] : [])])
}
const unblocks = (bs: string[], grain: 'whole' | 'paragraph' | 'sentence'): string =>
  grain === 'whole' ? bs.join('') : grain === 'paragraph' ? bs.join('\n\n') : bs.join(' ').replace(/ ?¶ ?/g, '\n\n')

/** Longest common subsequence, as matched index pairs. */
const lcs = (a: string[], b: string[]): [number, number][] => {
  const n = a.length, m = b.length
  const d = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i]![j] = a[i] === b[j] ? d[i + 1]![j + 1]! + 1 : Math.max(d[i + 1]![j]!, d[i]![j + 1]!)
  const out: [number, number][] = []
  let i = 0, j = 0
  while (i < n && j < m) if (a[i] === b[j]) out.push([i++, j++]); else if (d[i + 1]![j]! >= d[i]![j + 1]!) i++; else j++
  return out
}

/** Classic diff3 over blocks: a stretch changed on one side lands, a stretch
 *  changed differently on both is a clash. */
export const diff3 = (b: string[], o: string[], t: string[]) => {
  const mo = new Map(lcs(b, o)), mt = new Map(lcs(b, t))
  const sync = [...mo.keys()].filter((i) => mt.has(i)).map((i) => [i, mo.get(i)!, mt.get(i)!] as const)
  sync.push([b.length, o.length, t.length])
  const out: string[] = []
  const clashes: { base: string[]; ours: string[]; theirs: string[] }[] = []
  let bi = 0, oi = 0, ti = 0
  for (const [sb, so, st] of sync) {
    const cb = b.slice(bi, sb), co = o.slice(oi, so), ct = t.slice(ti, st)
    if (cb.length || co.length || ct.length) {
      if (same(co, cb)) out.push(...ct)
      else if (same(ct, cb) || same(co, ct)) out.push(...co)
      else { clashes.push({ base: cb, ours: co, theirs: ct }); out.push(...co) }
    }
    if (sb < b.length) out.push(b[sb]!)
    bi = sb + 1; oi = so + 1; ti = st + 1
  }
  return { out, clashes }
}

export const mergeProse = (item: string, b = '', o = '', t = '', grain: 'whole' | 'paragraph' | 'sentence'): { value: string; clashes: Clash[] } => {
  const { out, clashes } = diff3(blocks(b, grain), blocks(o, grain), blocks(t, grain))
  return {
    value: unblocks(out, grain),
    clashes: clashes.map((c) => ({ item, base: c.base.join(' / '), ours: c.ours.join(' / '), theirs: c.theirs.join(' / '), why: `both rewrote the same ${grain}` })),
  }
}

// --- items -----------------------------------------------------------------

/** Merge one item. Absent (undefined) means not there: never made, or removed. */
export const mergeOne = (id: string, b: unknown, o: unknown, t: unknown, rule: Rule): { value: unknown; clashes: Clash[] } => {
  if (same(o, t)) return { value: o, clashes: [] }
  if (same(o, b)) return { value: t, clashes: [] }
  if (same(t, b)) return { value: o, clashes: [] }
  if (o === undefined || t === undefined)
    return { value: o ?? t, clashes: [{ item: id, base: b, ours: o, theirs: t, why: o === undefined ? 'we removed it, they changed it' : 'they removed it, we changed it' }] }
  switch (rule.kind) {
    case 'take':
      return { value: rule.side === 'ours' ? o : t, clashes: [] }
    case 'set':
      return { value: mergeSet(b as unknown[], o as unknown[], t as unknown[]), clashes: [] }
    case 'prose':
      return mergeProse(id, b as string, o as string, t as string, rule.grain)
    case 'fields': {
      if (isObj(o) && isObj(t)) {
        const bb = isObj(b) ? b : {}
        const value: Record<string, unknown> = {}
        const clashes: Clash[] = []
        for (const k of new Set([...Object.keys(o), ...Object.keys(t), ...Object.keys(bb)])) {
          const r = mergeOne(`${id}.${k}`, bb[k], o[k], t[k], { kind: 'atom' })
          clashes.push(...r.clashes)
          if (r.value !== undefined) value[k] = r.value
        }
        return { value, clashes }
      }
    }
    // falls through
    case 'atom':
      return { value: o, clashes: [{ item: id, base: b, ours: o, theirs: t, why: b === undefined ? 'both added it, differently' : 'both changed it' }] }
  }
}

/** Merge three item maps; ruleFor says how each id merges. Clashed items keep
 *  ours until the person settles them. */
export const mergeItems = (b: Items, o: Items, t: Items, ruleFor: (id: string) => Rule): Merged => {
  const items: Items = new Map()
  const clashes: Clash[] = []
  // ours' order, then theirs' new items
  for (const id of new Set([...o.keys(), ...t.keys(), ...b.keys()])) {
    const r = mergeOne(id, b.get(id), o.get(id), t.get(id), ruleFor(id))
    clashes.push(...r.clashes)
    if (r.value !== undefined) items.set(id, r.value)
  }
  return { items, clashes }
}

/** A call's pending changes: each item it changed since its starting commit,
 *  with its value now (undefined = removed). */
export const pendingOf = (base: Items, now: Items): Items => {
  const p: Items = new Map()
  for (const id of new Set([...base.keys(), ...now.keys()])) if (!same(base.get(id), now.get(id))) p.set(id, now.get(id))
  return p
}

/** Catch-up (ADR 0046): lay pending changes over a moved branch. Only items
 *  the call changed are looked at; the rest is the new head as it is. */
export const replay = (base: Items, head: Items, pending: Items, ruleFor: (id: string) => Rule): Merged => {
  const items: Items = new Map(head)
  const clashes: Clash[] = []
  for (const [id, mine] of pending) {
    const r = mergeOne(id, base.get(id), mine, head.get(id), ruleFor(id))
    clashes.push(...r.clashes)
    if (r.value === undefined) items.delete(id); else items.set(id, r.value)
  }
  return { items, clashes }
}
