// codegraph: module reader
import { readAliases, readCode, resolveImport, type FileCode } from './code.js'
import {
  outsideId,
  type Component,
  type ComponentKind,
  type Container,
  storeId,
  type Field,
  type Holds,
  type Point,
  type Shape,
  type Store,
  type SystemMap,
  type Wire,
  type WireKind,
} from './schema.js'
import { isOnThisComputer } from '../dev-server/index.js' // codegraph: wire checks a dev server is on this computer
import { LIVE_UI_BLOCK, readUiBlock } from './blocks.js'
import { isRecipe, readRecipe } from './recipes.js'
import { DESIGN, readDesign } from './design.js'
import { PROPOSAL, readProposal } from './proposal.js'
import { readPrismaShape } from './prisma.js'
import { isOntologyFile, readOntology } from './ontology.js'
import { readEntities } from './entities.js'
import { readShape } from './shape.js'
import { readTags, type FileTags } from './tags.js'

export const CONFIG = 'codegraph.config.json'

type Config = {
  projects: string[]
  /** The software system this repo is part of, where that is more than it
   *  alone (ADR 0028); '' for none. */
  system: string
  containers: { name: string; kind: string; says: string; folders: string[]; dev: string }[]
}

/** Something in a repo that does not fit its tags, where it is, in plain words. */
export type Mismatch = {
  file: string
  line: number
  says: string
  /** Why the code breaks the design system here on purpose, when an
   *  exception says so (ADR 0024). Such a mismatch is listed apart, and
   *  does not fail the check. */
  onPurpose?: string
}

/** One import that reaches from one component into another. */
/** One import that reaches from one component into another: the file it is
 *  written in, the file it reaches, and whether it takes only types. */
export type Link = { path: string; line: number; from: Component; to: Component; file: string; names: string[]; types: boolean }

/** What the reader saw on the way to the map, which the check holds the
 *  code to. */
export type Facts = {
  map: SystemMap
  tagsOf: Map<string, FileTags>
  componentOf: Map<string, Component>
  links: Link[]
  /** Calls out of the repo, by where they are written. */
  calls: { path: string; line: number; from: Component; to: string }[]
  /** Where a lifecycle's field is compared to words, by file (ADR 0043). */
  compares: { path: string; line: number; field: string; words: string[] }[]
  /** Imports from one file to another of the same component, by the file
   *  importing; type-only imports left out. */
  within: Map<string, string[]>
  /** Reaches out of a container read from the code itself, where no
   *  `wire to` on the same line already says what it reaches. */
  reaches: { path: string; line: number; from: Component; what: string }[]
  /** What the reader could not place. */
  problems: Mismatch[]
}

const readConfig = (text: string | undefined, problems: Mismatch[]): Config | null => {
  if (text === undefined) return null
  try {
    const raw = JSON.parse(text) as {
      projects?: unknown
      system?: unknown
      containers?: Record<string, { kind?: unknown; says?: unknown; folders?: unknown; dev?: unknown }>
    }
    const words = (value: unknown): string => (typeof value === 'string' ? value : '')
    return {
      projects: Array.isArray(raw.projects) ? raw.projects.filter((p): p is string => typeof p === 'string') : [],
      system: words(raw.system).trim(),
      containers: Object.entries(raw.containers ?? {}).map(([name, c]) => ({
        name,
        kind: words(c.kind),
        says: words(c.says),
        dev: words(c.dev).trim().replace(/\/+$/, ''),
        folders: Array.isArray(c.folders)
          ? c.folders.filter((f): f is string => typeof f === 'string').map((f) => f.replace(/^\.\/|\/+$/g, ''))
          : [],
      })),
    }
  } catch {
    problems.push({ file: CONFIG, line: 1, says: `${CONFIG} is not JSON the reader can read` })
    return null
  }
}

const inFolder = (path: string, folder: string): boolean => folder === '' || path === folder || path.startsWith(folder + '/')

/** The kind of a wire between two components, from which kinds they are. */
const kindBetween = (from: ComponentKind, to: ComponentKind): WireKind =>
  from === 'page' && to === 'feature'
    ? 'asks'
    : from === 'page' && to === 'module'
      ? 'reads'
      : from === 'trigger'
        ? 'starts'
        : 'uses'

const routeMatches = (route: string, address: string): boolean => {
  const pattern = route
    .split('/')
    .map((part) => (part.startsWith(':') ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/')
  return new RegExp(`^${pattern}/?$`).test(address)
}

/** Lays the files of one repo out as its map (ADR 0008). */
export const buildMap = (point: Point, files: Map<string, string>): SystemMap => readFacts(point, files).map

export const readFacts = (point: Point, files: Map<string, string>): Facts => {
  const problems: Mismatch[] = []
  const config = readConfig(files.get(CONFIG), problems)
  const map: SystemMap = {
    point,
    setUp: config !== null,
    projects: config?.projects ?? [],
    system: config?.system ?? '',
    containers: [],
    components: [],
    stores: [],
    wires: [],
    outside: [],
    problems: [],
    proposal: null,
    design: null,
    uiBlocks: [],
    recipes: [],
    mockups: {},
    ontology: { terms: [], adrs: [] },
    entities: [],
  }
  const facts: Facts = { map, tagsOf: new Map(), componentOf: new Map(), links: [], within: new Map(), compares: [], calls: [], reaches: [], problems }
  const unread: string[] = []
  map.proposal = readProposal(files.get(PROPOSAL), unread)
  const design = files.get(DESIGN)
  map.design = design === undefined ? null : readDesign(design)
  problems.push(...unread.map((says) => ({ file: PROPOSAL, line: 1, says })))
  const misread: { file: string; says: string }[] = []
  map.ontology = readOntology(files, misread)
  problems.push(...misread.map(({ file, says }) => ({ file, line: 1, says })))
  const done = (): Facts => {
    map.problems = problems.map((p) => p.says)
    return facts
  }
  if (!config) return done()

  map.containers = config.containers.map(
    (c): Container => {
      // A dev server is only ever looked for on this computer (ADR 0024).
      const local = c.dev === '' || isOnThisComputer(c.dev)
      if (!local)
        problems.push({
          file: CONFIG,
          line: 1,
          says: `The dev server of container ${c.name} must be on this computer, like http://localhost:5173, not ${c.dev}`,
        })
      return { id: `container:${c.name}`, name: c.name, kind: c.kind, says: c.says, stores: [], dev: local ? c.dev : '' }
    },
  )
  const containerNamed = new Map(map.containers.map((c) => [c.name, c]))
  /** The container of this repo a call names, by its name alone or after the
   *  software system the repo says it is part of, in any case. */
  const containerCalled = (to: string): Container | undefined => {
    const [first = '', ...rest] = to.split('/')
    const name = rest.length && config.system && first.trim().toLowerCase() === config.system.toLowerCase() ? rest.join('/') : to
    return map.containers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
  }
  const aliases = readAliases(files.get('tsconfig.json') ?? files.get('jsconfig.json'))

  // The fields that hold an entity's status, looked for wherever they are compared.
  const watched = new Set(map.ontology.terms.flatMap((t) => (t.lifecycle?.field ? [t.lifecycle.field] : [])))
  const tagsOf = facts.tagsOf
  const codeOf = new Map<string, FileCode>()
  const componentOf = facts.componentOf
  const byId = new Map<string, Component>()
  const kept: { path: string; component: Component; said: FileTags['stores'][number] }[] = []

  for (const [path, text] of files) {
    if (path === CONFIG || path === PROPOSAL || path === DESIGN || isRecipe(path) || isOntologyFile(path) || path === 'tsconfig.json' || path === 'jsconfig.json') continue
    const tags = readTags(path, text)
    tagsOf.set(path, tags)
    problems.push(...tags.problems.map((says) => ({ file: path, line: 1, says })))
    const role = tags.role
    if (!role || role.kind === 'test' || role.kind === 'tooling' || role.kind === 'states') continue

    const homes = config.containers.filter((c) => c.folders.some((folder) => inFolder(path, folder)))
    if (homes.length !== 1) {
      problems.push({
        file: path,
        line: 1,
        says:
          homes.length === 0
            ? `${path} is not in any container's folders`
            : `${path} is in the folders of ${homes.map((h) => h.name).join(' and ')}`,
      })
      continue
    }
    const container = homes[0]!.name
    const id = `${container}:${role.kind}:${role.name}`
    let component = byId.get(id)
    if (!component) {
      component = {
        id,
        name: role.name,
        kind: role.kind,
        type: '',
        container,
        files: [],
        at: '',
        follows: '',
        start: false,
        trigger: '',
        frontDoor: [],
        shot: '',
      }
      byId.set(id, component)
      map.components.push(component)
    }
    if (role.type && component.type && role.type !== component.type)
      problems.push({ file: path, line: 1, says: `${role.name} is called both ${component.type} and ${role.type}` })
    component.type ||= role.type
    component.at ||= role.at
    component.follows ||= role.follows
    component.start ||= role.start
    component.trigger ||= role.trigger
    component.frontDoor.push(...tags.frontDoor)
    const code = readCode(path, text, watched)
    for (const c of code.compares) facts.compares.push({ path, ...c })
    codeOf.set(path, code)
    component.files.push({ path, names: code.names })
    componentOf.set(path, component)
    for (const { what, line } of code.reaches)
      if (!tags.wires.get(line)?.to) facts.reaches.push({ path, line, from: component, what })

    for (const store of tags.stores) {
      const keeper = containerNamed.get(store.in)
      if (!keeper) {
        problems.push({ file: path, line: 1, says: `${path} keeps ${store.name} in ${store.in}, which is not a container` })
        continue
      }
      keeper.stores.push(store.name)
      kept.push({ path, component, said: store })
    }
  }

  readStores(kept, files, facts)

  // UI blocks, each inside the component its file belongs to, and the states
  // the files beside them render (ADR 0024).
  for (const [path, tags] of tagsOf)
    for (const named of tags.uiBlocks) {
      const component = componentOf.get(path)
      const read = readUiBlock(path, files.get(path)!, named.name)
      if (!component)
        problems.push({ file: path, line: 1, says: `${path} names the UI block ${named.name}, but says no component it belongs to` })
      else if (!read) problems.push({ file: path, line: 1, says: `${path} names the UI block ${named.name}, but has no ${named.name} in it` })
      else {
        const dev = containerNamed.get(component.container)?.dev ?? ''
        const path_ = named.folder ? `${named.folder}/${named.name}` : named.name
        const live = dev ? `${dev}${LIVE_UI_BLOCK}?name=${encodeURIComponent(path_)}` : ''
        map.uiBlocks.push({ ...named, file: path, component: component.id, ...read, states: [], shot: '', live })
      }
    }
  for (const [path, tags] of tagsOf) {
    if (tags.role?.kind !== 'states') continue
    const of = tags.role.of
    const owner = map.uiBlocks.find((b) => b.name === of)
    if (!owner) {
      problems.push({ file: path, line: 1, says: `${path} gives states of ${of}, which is not a UI block` })
      continue
    }
    for (const name of readCode(path, files.get(path)!).names) owner.states.push({ name, file: path, shot: '' })
  }
  map.uiBlocks.sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name))

  // Recipes, each with the pages that say they follow it and its reference.
  for (const [path, text] of files) {
    if (!isRecipe(path)) continue
    const recipe = readRecipe(path, text)
    const reference = componentOf.get(recipe.reference)
    const page = reference?.kind === 'page' ? reference : undefined
    const dev = page ? (containerNamed.get(page.container)?.dev ?? '') : ''
    map.recipes.push({
      ...recipe,
      referencePage: page?.id ?? '',
      // An address with a :part in it needs a record to fill it, so it cannot be opened as it is.
      live: dev && page?.at && !page.at.includes(':') ? `${dev}${page.at.startsWith('/') ? '' : '/'}${page.at}` : '',
      pages: map.components.filter((c) => c.kind === 'page' && c.follows === recipe.name).map((c) => c.id),
    })
  }
  map.recipes.sort((a, b) => a.name.localeCompare(b.name))

  // Wires from imports, and calls out of the repo.
  const paths = new Set(files.keys())
  const found = new Map<string, Wire & { said: Set<string> }>()
  for (const [path, component] of componentOf) {
    const tags = tagsOf.get(path)!
    const code = codeOf.get(path)!
    for (const { from: specifier, line, names, types } of code.imports) {
      const target = resolveImport(path, specifier, paths, aliases)
      const reached = target ? componentOf.get(target) : undefined
      if (reached === component && !types) facts.within.set(path, [...(facts.within.get(path) ?? []), target!])
      if (!reached || reached === component) continue
      facts.links.push({ path, line, from: component, to: reached, file: target!, names, types })
      const key = `${component.id}>${reached.id}`
      const wire = found.get(key) ?? {
        from: component.id,
        to: reached.id,
        kind: kindBetween(component.kind, reached.kind),
        words: '',
        said: new Set<string>(),
      }
      found.set(key, wire)
      const words = tags.wires.get(line)?.words
      if (words) wire.said.add(words)
    }
    for (const [line, aimed] of tags.wires) {
      if (!aimed.to) continue
      facts.calls.push({ path, line, from: component, to: aimed.to })
      // A call to another container of this repo is a wire to it; anything
      // else leaves the repo, for the project to say what it reaches.
      const container = containerCalled(aimed.to)
      if (container?.name === component.container)
        problems.push({
          file: path,
          line,
          says: `${component.kind} ${component.name} calls ${container.name}, the container it is in; a wire inside a container is read from its imports.`,
        })
      else if (container) map.wires.push({ from: component.id, to: container.id, kind: 'calls', words: aimed.words })
      else map.outside.push({ from: component.id, to: outsideId(aimed.to), kind: 'calls', words: aimed.words })
    }
  }
  for (const wire of found.values()) {
    const [first, ...others] = [...wire.said]
    if (others.length) {
      const where = facts.links.find((l) => l.from.id === wire.from && l.to.id === wire.to)!
      problems.push({
        file: where.path,
        line: where.line,
        says: `The wire from ${wire.from} to ${wire.to} is given different words in different places.`,
      })
    }
    map.wires.push({ from: wire.from, to: wire.to, kind: wire.kind, words: first ?? '' })
  }

  // Pages lead to pages whose address they mention. An address a page has
  // outright goes to that page alone, not to any whose pattern also fits it.
  const pages = map.components.filter((c) => c.kind === 'page')
  const addressed = pages.filter((c) => c.at)
  const reachedBy = (address: string): Component[] => {
    const exact = addressed.filter((p) => p.at === address || p.at === address.replace(/\/$/, ''))
    return exact.length ? exact : addressed.filter((p) => routeMatches(p.at, address))
  }
  for (const page of pages) {
    const mentioned = new Set(page.files.flatMap((f) => codeOf.get(f.path)?.addresses ?? []))
    const reached = new Set([...mentioned].flatMap(reachedBy))
    for (const other of reached)
      if (other !== page) map.wires.push({ from: page.id, to: other.id, kind: 'leads to', words: '' })
  }

  map.entities = readEntities(facts)
  return done()
}

const parted = (path: string): string[] => path.split('/').filter((part) => part && part !== '.')

/** A path written beside a file, from the top of the repo. */
const besides = (file: string, written: string): string => {
  const parts = parted(file).slice(0, -1)
  for (const part of parted(written)) part === '..' ? parts.pop() : parts.push(part)
  return parts.join('/')
}

/** Every field in a shape that points at a store, by its place in the
 *  record: photo.ownerId. */
export const pointing = (shape: Shape, before = ''): { place: string; field: Field }[] =>
  shape.fields.flatMap((field) => {
    const place = before + field.name
    const inner = (holds: Holds): { place: string; field: Field }[] =>
      holds.kind === 'record' ? pointing(holds.shape, `${place}.`) : holds.kind === 'list' ? inner(holds.of) : []
    return [...(field.pointsAt ? [{ place, field }] : []), ...inner(field.holds)]
  })

/** The stores each module keeps, their shapes, and what they point at
 *  (ADR 0023). */
const readStores = (kept: { path: string; component: Component; said: FileTags['stores'][number] }[], files: Map<string, string>, facts: Facts): void => {
  const { map, problems } = facts
  const byPath = new Map<string, Store & { file: string; model: string }>()
  const keeperOf = new Map<string, Component>()
  for (const { path, component, said } of kept) {
    const where = said.inside ? `${said.inside}/${said.name}` : said.name
    const key = `${said.in}:${where}`
    map.wires.push({ from: component.id, to: storeId(said.in, where), kind: 'keeps', words: `keeps ${said.name}` })
    const first = keeperOf.get(key)
    if (first) {
      problems.push({ file: path, line: 1, says: `${where} is kept by both ${first.kind} ${first.name} and ${component.kind} ${component.name}` })
      continue
    }
    keeperOf.set(key, component)
    byPath.set(key, {
      id: storeId(said.in, where),
      name: said.name,
      path: where,
      inside: said.inside,
      container: said.in,
      keeper: component.id,
      says: '',
      schema: said.from ? besides(path, said.from.split('#')[0]!) : '',
      shape: null,
      file: path,
      model: said.from.split('#')[1] ?? '',
    })
  }

  for (const store of byPath.values()) {
    const at = { file: store.file, line: 1 }
    if (store.inside && !byPath.has(`${store.container}:${store.inside}`))
      problems.push({ ...at, says: `${store.file} keeps ${store.name} inside ${store.inside}, which is not a store in ${store.container}` })
    if (!store.schema) continue
    const text = files.get(store.schema)
    if (text === undefined) {
      problems.push({ ...at, says: `${store.file} shapes ${store.name} by ${store.schema}, which is not there` })
      continue
    }
    if (store.schema.endsWith('.prisma')) {
      // A Prisma schema holds many models; the tag says which is this store's.
      const read = store.model ? readPrismaShape(text, store.model) : null
      if (!read) {
        problems.push({
          ...at,
          says: store.model
            ? `${store.file} shapes ${store.name} by ${store.schema}, which has no model ${store.model}`
            : `${store.file} shapes ${store.name} by ${store.schema} without saying which model: end it with #<Model>`,
        })
        continue
      }
      store.shape = read.shape
      store.says = read.says
      continue
    }
    const read = readShape(text)
    if (!read) {
      problems.push({ file: store.schema, line: 1, says: `${store.schema} is not JSON the reader can read` })
      continue
    }
    store.shape = read.shape
    store.says = read.says
  }

  // A Prisma field points at a model; the store that model shapes is what it
  // points at on the map.
  const byModel = new Map([...byPath.values()].filter((s) => s.model).map((s) => [`${s.schema}#${s.model}`, s.path]))
  for (const store of byPath.values())
    if (store.model && store.shape)
      for (const field of store.shape.fields)
        if (field.pointsAt) field.pointsAt = byModel.get(`${store.schema}#${field.pointsAt}`) ?? field.pointsAt

  const all = [...byPath.values()]
  for (const store of all) {
    if (!store.shape) continue
    for (const { place, field } of pointing(store.shape)) {
      const named = field.pointsAt
      const exact = byPath.get(`${store.container}:${named}`)
      const byName = all.filter((s) => s.container === store.container && s.name === named)
      const target = exact ?? (byName.length === 1 ? byName[0] : undefined)
      if (!target) {
        problems.push({
          file: store.schema,
          line: 1,
          says: `The field ${place} of ${store.path} points at ${named}, which is not a store in ${store.container}`,
        })
        continue
      }
      map.wires.push({ from: store.id, to: target.id, kind: 'points at', words: field.says || place })
    }
  }
  map.stores = all.map(({ file: _file, model: _model, ...store }) => store)
}
