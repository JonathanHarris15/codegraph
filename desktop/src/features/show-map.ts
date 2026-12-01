// codegraph: feature show-map uses projects, reader, agents, cards, card-types, repo, github, places, sketches, members
import { whereIs } from '../modules/agents/index.js' // codegraph: wire finds where an agent is working
import { readCardTypes } from '../modules/card-types/index.js' // codegraph: wire reads the card types
import { card, join, systemCard, withLooks, type Card } from '../modules/cards/index.js' // codegraph: wire draws the map's cards
import { savedToken } from '../modules/github/index.js' // codegraph: wire gets the github token
import { roleOf, whoIsIn, type Role } from '../modules/members/index.js' // codegraph: wire tells what the person may do
import { mapKey, readingFolder } from '../modules/places/index.js' // codegraph: wire finds the folder to read
import { chooseBranch, findProject, type Project, type ProjectMember, type SoftwareSystem } from '../modules/projects/index.js' // codegraph: wire finds the project and its repos
import { idOfName, pointFor, PROPOSAL, proposalProgress, readMap, type DesignSystem, type Point, type Progress, type Recipe, type SystemMap, type UiBlock } from '../modules/reader/index.js' // codegraph: wire reads each repo's map
import { fetchMirror, mainLineRef, proposalsOnBranches, type Reach } from '../modules/repo/index.js' // codegraph: wire fetches from github and finds the main line
import { listSketches } from '../modules/sketches/index.js' // codegraph: wire finds the sketch behind a proposal

export type { Card, CardState, CardWire, Level, WireEnds } from '../modules/cards/index.js'
export type { DesignSystem, Token, TokenGroup, TokenPart, TokenTier, UiBlock, UiOption, UiState } from '../modules/reader/index.js'

/** Where an agent says it is working, as the card the canvas follows, and
 *  the UI block the live view follows, by its folder and name, when it
 *  names one ('' otherwise). */
export type AgentShown = { card: string; name: string; words: string; at: string; uiBlock: string }

/** The card and UI block an agent's words name: a UI block is followed on
 *  the canvas to the component it lives in (ADR 0024). */
const agentAt = (systemId: string, said: { card: string; words: string; at: string }, map: SystemMap): AgentShown => {
  const asked = said.card.match(/^ui block\s+(.+)$/i)?.[1]
  const block = asked ? map.uiBlocks.find((b) => (b.folder ? `${b.folder}/${b.name}` : b.name) === asked) : undefined
  return {
    card: `${systemId}/${block ? block.component : idOfName(said.card)}`,
    name: said.card,
    words: said.words,
    at: said.at,
    uiBlock: block ? asked! : '',
  }
}

/** How a member can get at a software system's code right now. */
export type SystemReach = Reach | 'not-on-github'

const WORDS: Record<Exclude<SystemReach, 'open'>, string> = {
  'no-access': 'You need adding to this repo on GitHub to open it.',
  offline: 'Reconnect to the internet to open this.',
  'not-on-github': 'This repo is not on GitHub yet, so only the member who has it can open it.',
}

export type SystemShown = {
  id: string
  name: string
  path: string
  point: Point
  /** Which map this is, the same for every member looking at the same one. */
  mapKey: string
  /** Whether this member can open it, and if not, why. */
  reach: SystemReach
  /** Looking at the main line: branches with a proposal being built. */
  proposalsElsewhere: string[]
  /** The sketch the proposal here came from has changed since it was read. */
  sketchMoved: boolean
  setUp: boolean
  problems: string[]
  /** How far the code has got toward the proposal at this point. */
  proposal: Progress | null
  agent: AgentShown | null
  /** Its DESIGN.md at this point, set up or not; null when it has none. */
  design: DesignSystem | null
  /** The named pieces of screen its pages are built from, by folder. */
  uiBlocks: UiBlock[]
  /** How each kind of its pages lays itself out. */
  recipes: RecipeShown[]
}

/** A recipe, with what the page beside it needs: its reference page's name
 *  and screenshot, and the names of the pages that follow it. */
export type RecipeShown = Recipe & { referenceName: string; referenceShot: string; pageNames: string[] }

const recipesShown = (map: SystemMap): RecipeShown[] => {
  const byId = new Map(map.components.map((c) => [c.id, c]))
  return map.recipes.map((r) => ({
    ...r,
    referenceName: byId.get(r.referencePage)?.name ?? '',
    referenceShot: byId.get(r.referencePage)?.shot ?? '',
    pageNames: r.pages.map((id) => byId.get(id)?.name ?? id),
  }))
}

export type MapShown = {
  card: Card
  /** Online for its members, not just on this computer. */
  online: boolean
  /** What the person signed in may do here. */
  role: Role | null
  /** Who else can be here, by id, for telling them apart. */
  members: ProjectMember[]
  me: string
  systems: SystemShown[]
  /** Names the code calls out to that no software system in the project
   *  answers to: shallow software systems, until a person says so. */
  suggestions: string[]
}

const blankMap = (point: Point): SystemMap => ({ point, setUp: false, projects: [], system: '', containers: [], components: [], stores: [], wires: [], outside: [], problems: [], proposal: null, design: null, uiBlocks: [], recipes: [], mockups: {}, ontology: { terms: [], adrs: [] }, entities: [] }) as unknown as SystemMap

/** Reads one software system, if this member can reach it. With no working copy
 *  its history is fetched from GitHub with their own access, and GitHub's answer
 *  decides (ADR 0018). Someone on a project with others opens on its GitHub main
 *  line, where everyone can meet, until they choose a branch themselves. */
const readOne = async (project: Project, system: SoftwareSystem, asked?: Point) => {
  const folder = readingFolder(system)
  let reach: SystemReach = 'open'
  if (!system.path) {
    if (project.online) reach = system.remote ? await fetchMirror(system.remote, savedToken()) : 'not-on-github'
    else if (system.remote && folder) reach = await fetchMirror(system.remote, savedToken())
  }
  if (reach !== 'open') return { system, point: { kind: 'live' } as Point, map: blankMap({ kind: 'live' }), reach, folder: '' }
  let point = asked
  if (!point && !system.path) {
    const main = folder ? await mainLineRef(folder) : ''
    const name = system.branch?.startsWith('origin/') ? system.branch : main
    point = name ? { kind: 'branch', name, where: 'cloud' } : { kind: 'live' }
  }
  if (!point) {
    const together = (project.members?.length ?? 0) > 1 && !system.branch
    const main = together ? await mainLineRef(folder) : ''
    const chosen = await pointFor(system.path, system.branch || (main.startsWith('origin/') ? main : ''))
    if (chosen.moved) chooseBranch(project.id, system.id, chosen.branch)
    point = chosen.point
  }
  return { system, point, map: await readMap(folder, point), reach, folder }
}

/** A project's map, each software system read at the point asked for, or
 *  else on the branch last chosen for it, or the live folder (ADR 0003). A
 *  chosen branch that has gone falls back to the main line, which is then
 *  remembered instead. */
export const showMap = async (projectId: string, points: Record<string, Point> = {}): Promise<MapShown> => {
  const project = findProject(projectId)
  if (!project) throw new Error('no project with that id')

  const read = await Promise.all(project.systems.map((system) => readOne(project, system, points[system.id])))

  const top = card(project.id, project.name, 'project', { kind: 'project' })
  const systems: SystemShown[] = []
  const answersTo = new Map<string, string>()

  // Repos that name the same software system are drawn as one, holding all
  // their containers (ADR 0028). A system only one repo names is that repo.
  const naming = new Map<string, typeof read>()
  for (const one of read)
    if (one.reach === 'open' && one.map.system) {
      const key = one.map.system.toLowerCase()
      naming.set(key, [...(naming.get(key) ?? []), one])
    }
  /** The card each repo is drawn in at the project level, by the repo's id. */
  const drawnIn = new Map<string, string>()
  const joined = new Map<string, Card>()
  for (const [key, repos] of naming) {
    if (repos.length < 2) continue
    const id = `system:${key.replace(/[^a-z0-9]+/g, '-')}`
    joined.set(
      id,
      card(id, repos[0]!.map.system, 'system', {
        kind: 'software system',
        says: `${repos.length} repos: ${repos.map((r) => r.system.name).join(', ')}`,
      }),
    )
    for (const r of repos) drawnIn.set(r.system.id, id)
    answersTo.set(key, id)
  }
  const cardOf = (repoId: string): string => drawnIn.get(repoId) ?? repoId

  for (const { system, point, map, reach, folder } of read) {
    const own = reach === 'open' ? systemCard(system.id, system.name, map) : card(system.id, system.name, 'system', { kind: 'software system', says: WORDS[reach], outOfReach: WORDS[reach] })
    const into = joined.get(cardOf(system.id))
    if (into) {
      if (!top.children.includes(into)) top.children.push(into)
      into.children.push(...own.children.map((c) => ({ ...c, repo: system.id, repoName: system.name })))
      into.wires.push(...own.wires)
    } else top.children.push(own)
    const onMain = reach === 'open' && folder && (await mainLineRef(folder)).replace(/^origin\//, '') === ((point.kind === 'branch' ? point.name : point.kind === 'live' ? (point.branch ?? '') : '').replace(/^origin\//, ''))
    const sketch = map.proposal?.sketch ? listSketches(project.id).find((s) => s.name === map.proposal?.sketch) : undefined
    const said = point.kind === 'live' && system.path ? whereIs(system.path) : null
    systems.push({
      id: system.id,
      name: system.name,
      path: system.path,
      point,
      mapKey: mapKey(point),
      reach,
      proposalsElsewhere: onMain ? await proposalsOnBranches(folder, PROPOSAL) : [],
      sketchMoved: Boolean(sketch && map.proposal?.sketchAt && sketch.updatedAt > map.proposal.sketchAt),
      setUp: map.setUp,
      problems: map.problems,
      proposal: map.proposal && folder ? await proposalProgress(folder, map) : null,
      agent: said ? agentAt(system.id, said, map) : null,
      design: map.design,
      uiBlocks: map.uiBlocks,
      recipes: recipesShown(map),
    })
    answersTo.set(system.name.toLowerCase(), system.id)
    if (system.remote) answersTo.set(system.remote.split('/').pop()!.toLowerCase(), system.id)
  }

  for (const shallow of project.shallow) {
    top.children.push(
      card(shallow.id, shallow.name, 'system', {
        kind: 'shallow software system',
        says: 'Run by someone else; no repo here',
      }),
    )
    for (const name of [shallow.name, ...shallow.answersTo]) answersTo.set(name.toLowerCase(), shallow.id)
  }
  for (const person of project.people)
    top.children.push(card(person.id, person.name, 'system', { kind: 'person', says: 'Uses the software' }))

  /** The container a wire to a repo meets: the one named after a slash, or
   *  else its first. */
  const containerIn = (repoId: string, named: string): string => {
    const map = read.find((r) => r.system.id === repoId)?.map
    const found = map?.containers.find((c) => c.name === named) ?? map?.containers[0]
    return found ? `${repoId}/${found.id}` : ''
  }
  const suggestions = new Set<string>()
  for (const { system, map } of read)
    for (const call of map.outside) {
      const [name = '', named = ''] = call.to.replace(/^outside:/, '').split('/')
      let reached = answersTo.get(name.toLowerCase())
      if (!reached) {
        suggestions.add(name)
        continue
      }
      // A wire to a software system of several repos reaches the repo with
      // the container it names, or else the first that is not its own.
      if (joined.has(reached)) {
        const repos = [...drawnIn].filter(([repo, into]) => into === reached && repo !== system.id).map(([repo]) => repo)
        reached = repos.find((repo) => read.find((r) => r.system.id === repo)?.map.containers.some((c) => c.name === named)) ?? repos[0] ?? ''
      }
      if (reached === system.id) {
        // The repo names itself and then one of its own containers: a call
        // between two containers of one repo, which the reader cannot tell
        // from a call out, since a repo does not know what it is called.
        const into = top.children.find((c) => c.id === cardOf(system.id))
        const container = map.components.find((c) => c.id === call.from)?.container
        const target = map.containers.find((c) => c.name.toLowerCase() === named.trim().toLowerCase())
        if (into && container && target && target.name !== container)
          join(into.wires, { ...call, from: `${system.id}/container:${container}`, to: `${system.id}/${target.id}`, ends: [{ from: `${system.id}/${call.from}`, to: `${system.id}/${target.id}` }] })
        continue
      }
      if (!reached) continue
      const from = cardOf(system.id)
      const to = cardOf(reached)
      const starts = `${system.id}/${call.from}`
      const meets = containerIn(reached, named)
      if (from === to) {
        // Two repos of one software system: the wire joins their containers.
        const container = map.components.find((c) => c.id === call.from)?.container
        if (container && meets) join(joined.get(from)!.wires, { ...call, from: `${system.id}/container:${container}`, to: meets, ends: [{ from: starts, to: meets }] })
        continue
      }
      join(top.wires, { ...call, from, to, ends: [{ from: starts, to: joined.has(to) && meets ? meets : reached }] })
    }

  const me = whoIsIn()?.id ?? ''
  return {
    card: withLooks(top, readCardTypes()),
    online: project.online ?? false,
    role: roleOf(project, me),
    members: project.members ?? [],
    me,
    systems,
    suggestions: [...suggestions],
  }
}
