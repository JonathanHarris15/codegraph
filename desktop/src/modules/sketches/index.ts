// codegraph: module sketches
// codegraph: front door LOOSE, SHARED_WITH_ME, isStore, keepMockupBytes, useFolder, sketchesFolder, copySketchFiles, listSketches, newSketch, readSketch, writeSketch, removeSketch, listFolders, newFolder, readFolder, writeFolder, removeFolder, tidyFolders, mayFileIn, withNotesAsAnnotations, keepMockup, mockupFile, mockupUrl, blankCard, hubOf, isHub, looksDrawn, wireOfHub, wireStores, Sketch, SketchCard, SketchField, SketchWire, WireSides, Note, Level, CardState, CardLook, CardShape, SketchFolder, FolderDone
import { randomUUID } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { Sketch, SketchCard, SketchFolder } from './schema.js'
import { keepWhole } from '../machine/index.js' // codegraph: wire writes each file whole
import schema from './sketches.schema.json'
import { checkerFor } from '../schemas/index.js' // codegraph: wire checks each record against the store's shape before it is written
import { iMay } from '../members/index.js' // codegraph: wire checks the member may draw
import { findProject } from '../projects/index.js' // codegraph: wire finds the project a sketch is in
import { LOOSE } from './schema.js'

export { LOOSE, SHARED_WITH_ME, blankCard, hubOf, isHub, isStore, looksDrawn, wireOfHub, wireStores } from './schema.js'
export type { CardLook, CardShape, CardState, Level, Note, Sketch, SketchCard, SketchField, SketchFolder, SketchWire, WireSides } from './schema.js'

/** Holds every write of a sketch to its shape (ADR 0023). */
const check = checkerFor(schema, 'sketches')

/** What came of a change to a library's folders, and the folder as it now is. */
export type FolderDone = { ok: boolean; folder?: SketchFolder; problem?: string }

/** Whether this person may change the folders of a library: their own always,
 *  a project's unless they only view it, and never what others shared with them. */
export const mayFileIn = (library: string): boolean => {
  if (library === LOOSE) return true
  const project = findProject(library)
  return Boolean(project && iMay(project, 'draw'))
}

let folder = ''

/** The shell says where this computer keeps codegraph's files; tests say a
 *  temp folder. Each sketch is a folder of its own under its project:
 *  sketch.json, and its mockups beside it as pictures. */
export const useFolder = (where: string): void => {
  folder = where
}

const projectFolder = (projectId: string): string => {
  if (!folder) throw new Error('sketches: no folder chosen yet')
  return join(folder, 'sketches', projectId)
}

/** Where one sketch's files live, so an agent can be pointed at them. */
export const sketchesFolder = (projectId: string, sketchId: string): string => join(projectFolder(projectId), sketchId)

/** Copies a sketch's own files, its mockups among them, to where another
 *  sketch keeps its own, before that sketch is written there. */
export const copySketchFiles = (from: { projectId: string; sketchId: string }, to: { projectId: string; sketchId: string }): void => {
  const there = sketchesFolder(from.projectId, from.sketchId)
  if (existsSync(there)) cpSync(there, sketchesFolder(to.projectId, to.sketchId), { recursive: true })
}

const fileOf = (projectId: string, sketchId: string): string => join(sketchesFolder(projectId, sketchId), 'sketch.json')

export type SketchListed = Pick<Sketch, 'id' | 'name' | 'createdAt' | 'updatedAt' | 'from' | 'folderId'>

export const listSketches = (projectId: string): SketchListed[] => {
  const where = projectFolder(projectId)
  if (!existsSync(where)) return []
  return readdirSync(where)
    .flatMap((id) => {
      const sketch = readSketch(projectId, id)
      return sketch ? [{ id, name: sketch.name, createdAt: sketch.createdAt, updatedAt: sketch.updatedAt, from: sketch.from, folderId: sketch.folderId ?? '' }] : []
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export const newSketch = (projectId: string, name: string, root: SketchCard, from = ''): Sketch => {
  const now = new Date().toISOString()
  return { id: randomUUID(), projectId, name: name.trim() || 'Untitled sketch', createdAt: now, updatedAt: now, from, root }
}

export const readSketch = (projectId: string, sketchId: string): Sketch | null => {
  try {
    return JSON.parse(readFileSync(fileOf(projectId, sketchId), 'utf8')) as Sketch
  } catch {
    return null
  }
}

/** Written to a neighbour first, then moved over, so a crash cannot shred it. */
export const writeSketch = (sketch: Sketch): void => {
  const path = fileOf(sketch.projectId, sketch.id)
  check(sketch)
  keepWhole(path, JSON.stringify(sketch, null, 2))
}

/** Folders are kept apart from the sketches, one file each, under their library. */
const foldersOf = (library: string): string => {
  if (!folder) throw new Error('sketches: no folder chosen yet')
  return join(folder, 'sketch-folders', library)
}
const folderFile = (library: string, id: string): string => join(foldersOf(library), `${id}.json`)

export const newFolder = (library: string, name: string, parentId = ''): SketchFolder => ({
  id: randomUUID(),
  library,
  name: name.trim() || 'New folder',
  parentId,
  createdAt: new Date().toISOString(),
})

export const readFolder = (library: string, id: string): SketchFolder | null => {
  try {
    return JSON.parse(readFileSync(folderFile(library, id), 'utf8')) as SketchFolder
  } catch {
    return null
  }
}

export const writeFolder = (one: SketchFolder): void => {
  const path = folderFile(one.library, one.id)
  keepWhole(path, JSON.stringify(one, null, 2))
}

export const removeFolder = (library: string, id: string): void => {
  rmSync(folderFile(library, id), { force: true })
}

/** A library's folders, by name. */
export const listFolders = (library: string): SketchFolder[] => {
  const where = foldersOf(library)
  if (!existsSync(where)) return []
  return readdirSync(where)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      const one = readFolder(library, name.slice(0, -'.json'.length))
      return one ? [one] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Two people moving folders at once, or one deleting a folder another is
 *  filing into, can leave a folder inside a folder that is gone, or inside
 *  itself. Such a folder is shown at the top, so nothing is ever out of reach. */
export const tidyFolders = (folders: SketchFolder[]): SketchFolder[] => {
  const byId = new Map(folders.map((f) => [f.id, byId_(f, folders)]))
  // A loop is broken where the walk up first comes back round.
  for (const start of byId.keys()) {
    const walked = new Set<string>()
    let at = byId.get(start)
    while (at && at.parentId) {
      walked.add(at.id)
      const up = byId.get(at.parentId)
      if (!up) break
      if (walked.has(up.id)) {
        byId.set(at.id, { ...at, parentId: '' })
        break
      }
      at = up
    }
  }
  return [...byId.values()]
}

/** A folder whose parent is gone sits at the top. */
const byId_ = (one: SketchFolder, all: SketchFolder[]): SketchFolder =>
  one.parentId && !all.some((f) => f.id === one.parentId) ? { ...one, parentId: '' } : one

export const removeSketch = (projectId: string, sketchId: string): void => {
  rmSync(sketchesFolder(projectId, sketchId), { recursive: true, force: true })
}

/** Copies a picture in as a card's mockup and hands back its file name. */
export const keepMockup = (projectId: string, sketchId: string, cardId: string, picture: string): string => {
  const name = `${cardId}${extname(picture).toLowerCase() || '.png'}`
  mkdirSync(sketchesFolder(projectId, sketchId), { recursive: true })
  copyFileSync(picture, mockupFile(projectId, sketchId, name))
  return name
}

/** Puts a card's mockup in place from the online copy. */
export const keepMockupBytes = (projectId: string, sketchId: string, name: string, bytes: Buffer): void => {
  mkdirSync(sketchesFolder(projectId, sketchId), { recursive: true })
  writeFileSync(mockupFile(projectId, sketchId, name), bytes)
}

export const mockupFile = (projectId: string, sketchId: string, name: string): string =>
  join(sketchesFolder(projectId, sketchId), name)

const KINDS: Record<string, string> = { '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif', '.webp': 'webp' }

/** A mockup as a data URL, for a page to show; '' when it is not there. */
export const mockupUrl = (projectId: string, sketchId: string, name: string): string => {
  const file = mockupFile(projectId, sketchId, name)
  if (!name || !existsSync(file)) return ''
  return `data:image/${KINDS[extname(file).toLowerCase()] ?? 'png'};base64,${readFileSync(file).toString('base64')}`
}

/** A sketch with the notes drawn on its levels before annotations existed
 *  turned into sticky notes on a layer of their own, where they now live. */
export const withNotesAsAnnotations = (sketch: Sketch): Sketch => {
  const items: NonNullable<Sketch['layers']>[number]['items'] = []
  const strip = (card: SketchCard): SketchCard => {
    for (const note of card.notes ?? [])
      items.push({ id: note.id, at: card.id, kind: 'sticky', x: note.x, y: note.y, w: 180, h: 110, text: note.text, color: 'yellow' })
    return { ...card, notes: [], children: card.children.map(strip) }
  }
  const root = strip(sketch.root)
  if (!items.length) return sketch
  const layers = sketch.layers ?? []
  const kept = layers.find((l) => l.name === 'Notes')
  return {
    ...sketch,
    root,
    layers: kept
      ? layers.map((l) => (l === kept ? { ...l, items: [...l.items, ...items] } : l))
      : [...layers, { id: `notes-${sketch.id.slice(0, 8)}`, name: 'Notes', shown: true, snaps: true, items }],
  }
}
