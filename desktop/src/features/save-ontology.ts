// codegraph: feature save-ontology uses projects, reader, repo
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the repo's folder
import { adrFileFor, live, readMap, termFileFor, writeAdr, writeTerm, type Adr, type Term } from '../modules/reader/index.js' // codegraph: wire writes the term or decision as text
import { leaveMainLine, removeWorkingFile, writeWorkingFile } from '../modules/repo/index.js' // codegraph: wire writes the file on a branch

/** A term as a person writes it; its file, sum and where it was borrowed
 *  from are codegraph's to say. */
export type TermDraft = Omit<Term, 'file' | 'sum' | 'borrowed'>
export type AdrDraft = Omit<Adr, 'file'>

export type Saved = { ok: boolean; branch: string; file: string; problem: string }

const refused = (problem: string): Saved => ({ ok: false, branch: '', file: '', problem })

/** The working copy to write in, moved off its main line first, so what the
 *  ontology map says can be looked at before it is merged. */
const writableCopy = async (projectId: string, systemId: string): Promise<{ path: string; branch: string } | string> => {
  const system = findProject(projectId)?.systems.find((s) => s.id === systemId)
  if (!system?.path) return 'That repo is not on this computer, so its terms and decisions can only be looked at here.'
  const branch = await leaveMainLine(system.path, 'ontology')
  return branch ? { path: system.path, branch } : 'Git would not start the branch ontology, so nothing was changed.'
}

/** Writes a term to its file in a repo's codegraph/terms/, moving the file when
 *  it is renamed. A borrowed copy is never written here (ADR 0036). */
export const saveTerm = async (projectId: string, systemId: string, term: TermDraft, was = ''): Promise<Saved> => {
  const system = findProject(projectId)?.systems.find((s) => s.id === systemId)
  if (system?.path) {
    const terms = (await readMap(system.path, live)).ontology.terms
    const borrowed = terms.find((t) => t.borrowed && [term.name, was].some((n) => n && t.name.toLowerCase() === n.toLowerCase()))
    if (borrowed) return refused(`${borrowed.name} is borrowed from ${borrowed.borrowed!.from}. Change it there, then borrow it again.`)
  }
  const copy = await writableCopy(projectId, systemId)
  if (typeof copy === 'string') return refused(copy)
  const file = termFileFor(term.name)
  writeWorkingFile(copy.path, file, writeTerm(term))
  if (was && termFileFor(was) !== file) removeWorkingFile(copy.path, termFileFor(was))
  return { ok: true, branch: copy.branch, file, problem: '' }
}

/** Writes an ADR to its file in a repo's codegraph/adr/, on the template,
 *  moving the file when its title changes (ADR 0035). */
export const saveAdr = async (projectId: string, systemId: string, adr: AdrDraft): Promise<Saved> => {
  const copy = await writableCopy(projectId, systemId)
  if (typeof copy === 'string') return refused(copy)
  const file = adrFileFor(adr.number, adr.title)
  const before = (await readMap(copy.path, live)).ontology.adrs.find((a) => a.number === adr.number)
  writeWorkingFile(copy.path, file, writeAdr(adr))
  if (before && before.file !== file) removeWorkingFile(copy.path, before.file)
  return { ok: true, branch: copy.branch, file, problem: '' }
}

/** Takes a term out of a repo by taking its file away, on a branch off the
 *  main line, so the deletion shows as a diff to commit like any edit. A
 *  borrowed copy goes the same way. */
export const deleteTerm = async (projectId: string, systemId: string, name: string): Promise<Saved> => {
  const system = findProject(projectId)?.systems.find((s) => s.id === systemId)
  const terms = system?.path ? (await readMap(system.path, live)).ontology.terms : []
  const term = terms.find((t) => t.name.toLowerCase() === name.toLowerCase())
  if (system?.path && !term) return refused(`There is no term called ${name} to delete.`)
  const copy = await writableCopy(projectId, systemId)
  if (typeof copy === 'string') return refused(copy)
  removeWorkingFile(copy.path, term!.file)
  return { ok: true, branch: copy.branch, file: term!.file, problem: '' }
}

/** Takes a decision out of a repo the same way, by its number. */
export const deleteAdr = async (projectId: string, systemId: string, number: number): Promise<Saved> => {
  const system = findProject(projectId)?.systems.find((s) => s.id === systemId)
  const adr = system?.path ? (await readMap(system.path, live)).ontology.adrs.find((a) => a.number === number) : undefined
  if (system?.path && !adr) return refused(`There is no ADR ${number} to delete.`)
  const copy = await writableCopy(projectId, systemId)
  if (typeof copy === 'string') return refused(copy)
  removeWorkingFile(copy.path, adr!.file)
  return { ok: true, branch: copy.branch, file: adr!.file, problem: '' }
}
