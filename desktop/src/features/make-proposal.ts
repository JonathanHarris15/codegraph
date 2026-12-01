// codegraph: feature make-proposal uses reader, projects, sketches, repo, machine, card-types
import { extname } from 'node:path'
import { rememberLooks } from '../modules/card-types/index.js' // codegraph: wire remembers how drawn cards look
import { sameFolder } from '../modules/machine/index.js' // codegraph: wire tells whether two folders are the same
import { listProjects, type Project, type SoftwareSystem } from '../modules/projects/index.js' // codegraph: wire finds the project and its repos
import { // codegraph: wire works out what the sketch changes
  changesAnything,
  live,
  PROPOSAL,
  proposalFrom,
  readMap,
  storeName,
  type DrawnCard,
  type Proposal,
  type ProposedStore,
  type SystemMap,
} from '../modules/reader/index.js'
import { headOf, readSoftwareSystem, writeProposal, type Picture } from '../modules/repo/index.js' // codegraph: wire writes the proposal on the branch
import { looksDrawn, listSketches, mockupFile, readSketch, type Sketch, type SketchCard } from '../modules/sketches/index.js' // codegraph: wire reads the sketch and its mockups

/** The system card a sketch draws for one software system: by the id a
 *  snapshot of the map kept, or else by name. A repo that is part of a
 *  software system kept in several is drawn in that system's card, by the
 *  name its config gives (ADR 0028). */
const drawnFor = (sketch: Sketch, system: SoftwareSystem, partOf: string): SketchCard | undefined => {
  const systems = sketch.root.children.filter((c) => c.level === 'system')
  const named = (name: string) => systems.find((c) => c.name.trim().toLowerCase() === name.toLowerCase())
  return (
    systems.find((c) => c.id === system.id) ??
    (partOf ? (systems.find((c) => c.id === `system:${partOf.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`) ?? named(partOf)) : undefined) ??
    named(system.name)
  )
}

type Sibling = { id: string; name: string; path: string; map: SystemMap | null }

/** The repos a software system is kept in besides this one: each that names
 *  the same system, with its map where it is on this computer to read. A
 *  repo that is not cannot say, so only the cards a snapshot kept tell
 *  which are its. */
const siblingsOf = async (project: Project, here: SoftwareSystem, partOf: string): Promise<Sibling[]> => {
  if (!partOf) return []
  const found: Sibling[] = []
  for (const s of project.systems) {
    if (s.id === here.id) continue
    const map = s.path ? await readMap(s.path, live) : null
    if (!map || map.system.toLowerCase() === partOf.toLowerCase()) found.push({ id: s.id, name: s.name, path: s.path, map })
  }
  return found
}

/** What a sketch draws in a software system of several repos that is one
 *  repo's: the containers a snapshot kept for it or its map has by name, and,
 *  where asked, those no repo of the system has yet. A wire between two
 *  repos' containers is left to the code that makes it. */
const partFor = (card: SketchCard, repoId: string, map: SystemMap, siblings: Sibling[], withNew: boolean): SketchCard => {
  if (!siblings.length) return card
  const theirs = (c: SketchCard) =>
    siblings.some((o) => c.id.startsWith(`${o.id}/`) || (!c.id.startsWith(`${repoId}/`) && o.map?.containers.some((m) => m.name === c.name.trim())))
  const mine = (c: SketchCard) => c.id.startsWith(`${repoId}/`) || map.containers.some((m) => m.name === c.name.trim())
  const children = card.children.filter((c) => !theirs(c) && (mine(c) || withNew))
  const kept = new Set(children.map((c) => c.id))
  return { ...card, children, wires: card.wires.filter((w) => kept.has(w.from) && kept.has(w.to)) }
}

const counted = (proposal: Proposal): string => {
  const all = [...proposal.containers, ...proposal.components, ...proposal.wires, ...proposal.stores]
  const gone = all.filter((x) => x.gone).length
  const parts = [all.length - gone ? `${all.length - gone} to build` : '', gone ? `${gone} to take away` : ''].filter(Boolean)
  return parts.join(' and ')
}

/** A store the proposal draws, and every field it should have. */
const storeLines = (s: ProposedStore, map: SystemMap): string[] => {
  const there = map.stores.some((m) => m.container === s.container && m.path === s.path)
  if (s.gone) return [`- take away ${storeName(s)}`]
  const how = s.fields ? (s.others ? `, open to ${s.others}` : ', fixed') : ''
  return [
    `- ${there ? 'change' : 'build'} ${storeName(s)}${how}${s.says ? `: ${s.says}` : ''}`,
    ...(s.fields ?? []).map((f) => `    ${f.name}: ${f.holds}${f.needed ? ', needed' : ''}${f.pointsAt ? `, points at ${f.pointsAt}` : ''}`),
  ]
}

const listOf = (proposal: Proposal, map: SystemMap): string[] => [
  ...proposal.containers.map((c) => `- ${c.gone ? 'take away' : 'build'} container ${c.name}${c.kind ? ` (${c.kind})` : ''}${c.says ? `: ${c.says}` : ''}`),
  ...proposal.components.map(
    (c) => `- ${c.gone ? 'take away' : 'build'} ${c.container}/${c.kind} ${c.name}${c.type ? `, tagged as ${c.type}` : ''}${c.at ? ` at ${c.at}` : ''}${c.says ? `: ${c.says}` : ''}${c.mockup ? ` (mockup ${c.mockup})` : ''}`,
  ),
  ...proposal.wires.map((w) => `- ${w.gone ? 'take away' : 'build'} the wire ${w.from} ${w.kind} ${w.to}${w.words ? `: ${w.words}` : ''}`),
  ...proposal.stores.flatMap((s) => storeLines(s, map)),
]

/** Makes the proposal on the branch an agent works on from a sketch of the
 *  project: what the sketch draws for this repo's software system that its
 *  map does not have, and what it takes away. One repo at a time; it says
 *  which other systems the sketch changes, so each gets its own (ADR 0007). */
export const makeProposal = async (repo: string, name: string, shortName = '', replace = false): Promise<string> => {
  const all = listProjects()
  const served = shortName ? [shortName.toLowerCase()] : (await readMap(repo, live)).projects
  const projects = all.filter((p) => served.includes(p.shortName))

  let project: Project | undefined
  let sketch: Sketch | null = null
  for (const p of projects) {
    const listed = listSketches(p.id).find((s) => s.id === name || s.name.toLowerCase() === name.toLowerCase())
    sketch = listed ? readSketch(p.id, listed.id) : null
    if (sketch) {
      project = p
      break
    }
  }
  if (!project || !sketch)
    return `There is no sketch called "${name}" in ${projects.length ? projects.map((p) => p.shortName).join(', ') : 'any project this repo names'}. Call \`sketches\` to see them.`

  const system = project.systems.find((s) => s.path && sameFolder(s.path, repo))
  if (!system) return `This repo is not one of the software systems of ${project.name} on this computer. Link it in the app first.`
  const partOf = (await readMap(repo, live)).system
  const named = await siblingsOf(project, system, partOf)
  const drawn = drawnFor(sketch, system, named.some((o) => o.map) ? partOf : '')
  // A repo not on this computer is only known to be part of it by a card a
  // snapshot kept for it.
  const siblings = named.filter((o) => o.map || drawn?.children.some((c) => c.id.startsWith(`${o.id}/`)))
  if (!drawn)
    return `The sketch "${sketch.name}" draws nothing for ${system.name}. It draws: ${sketch.root.children.filter((c) => c.level === 'system').map((c) => c.name || '(unnamed)').join(', ') || 'no software systems'}.`

  const facts = await readSoftwareSystem(repo)
  if (!facts.branch || facts.branch === 'HEAD' || facts.branch === facts.mainLine || ['main', 'master'].includes(facts.branch))
    return `You are on ${facts.branch || 'no branch'}. A proposal can never start on the main line: use a branch already in progress, or make one named after the change (\`git switch -c <name>\`), then call \`propose\` again.`

  const map = await readMap(repo, live)
  if (map.proposal && !replace)
    return `There is already a proposal on ${facts.branch}${map.proposal.says ? `: "${map.proposal.says}"` : ''}. A branch has one at most. Build that one, or call \`propose\` again with replace set to replace it.`

  const pictures: Picture[] = []
  const fromSnapshot = sketch.from !== ''
  const make = (card: SketchCard, against: typeof map, keep: Picture[]): Proposal =>
    proposalFrom(card as DrawnCard, against, {
      absentIsGone: fromSnapshot,
      mockupName: (page) => {
        const file = `${page.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}${extname(page.mockup ?? '').toLowerCase() || '.png'}`
        keep.push({ name: file, from: mockupFile(project.id, sketch.id, page.mockup ?? '') })
        return file
      },
    })

  const mine = partFor(drawn, system.id, map, siblings, true)
  const proposal = { ...make(mine, map, pictures), says: sketch.name, sketch: sketch.name, sketchAt: sketch.updatedAt, base: await headOf(repo) }
  const others: string[] = []
  // The other repos of this software system, each with its own containers.
  for (const sibling of siblings) {
    if (!sibling.path || !sibling.map) {
      others.push(`- ${sibling.name} is not on this computer. Clone it, then propose there.`)
      continue
    }
    const changes = make(partFor(drawn, sibling.id, sibling.map, [...siblings.filter((o) => o !== sibling), { id: system.id, name: system.name, path: repo, map }], false), sibling.map, [])
    if (changesAnything(changes)) others.push(`- ${sibling.name}, at ${sibling.path}: ${counted(changes)}. Propose there on a branch of its own.`)
  }
  const fresh = siblings.length ? mine.children.filter((c) => !c.id.startsWith(`${system.id}/`) && !map.containers.some((m) => m.name === c.name.trim())) : []
  for (const c of fresh)
    others.push(`- ${c.name || '(unnamed)'} is new to ${drawn.name}, so it is in this repo's proposal. If it belongs in another of its repos, or a new one, take it out here and propose there.`)
  for (const card of sketch.root.children.filter((c) => c.level === 'system' && c !== drawn)) {
    if (card.kind === 'person' || card.kind === 'shallow software system') continue
    const theirs = project.systems.find((s) => s.id === card.id || s.name.toLowerCase() === card.name.trim().toLowerCase())
    if (!theirs) {
      others.push(`- ${card.name || '(unnamed)'} has no repo yet. Make one, set it up, then propose there.`)
      continue
    }
    if (!theirs.path) {
      others.push(`- ${theirs.name} is not on this computer. Clone it, then propose there.`)
      continue
    }
    const changes = make(card, await readMap(theirs.path, live), [])
    if (changesAnything(changes)) others.push(`- ${theirs.name}, at ${theirs.path}: ${counted(changes)}. Propose there on a branch of its own.`)
  }
  const elsewhere = others.length ? ['', 'The sketch changes other repos too:', ...others] : []

  if (!changesAnything(proposal))
    return [`The sketch "${sketch.name}" changes nothing in ${system.name}; no proposal was written.`, ...elsewhere].join('\n')

  rememberLooks(looksDrawn(mine))
  writeProposal(repo, proposal, pictures)
  return [
    `Wrote the proposal to ${PROPOSAL} on ${facts.branch}: ${counted(proposal)}.`,
    ...listOf(proposal, map),
    '',
    'Call `check` to see what is left; it fails until the proposal is built. Call `working-on` before each card. Push now, and again as parts get built, so other members can watch.',
    ...elsewhere,
  ].join('\n')
}
