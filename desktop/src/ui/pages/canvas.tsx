// codegraph: page canvas at /projects/:id
import { levelInside, showLevel } from '../components/levels-help.js' // codegraph: wire shows help for each level
import { ChevronDown, Pencil } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AgentConnection } from '../../features/connect-agent.js' // codegraph: wire shows the agent it connects
import type { SketchListed } from '../../features/list-sketches.js'
import type { MapShown, SystemShown } from '../../features/show-map.js'
import type { Layer } from '../../modules/annotations/index.js' // codegraph: wire keeps the layers of notes
import { forgetting, movedTo, type Arrangement } from '../../modules/arrangements/schema.js' // codegraph: wire keeps where cards are moved to
import { mergeItems, sameDoc, undoStep } from '../../modules/together/index.js' // codegraph: wire merges and undoes changes made together
import type { Point, Progress } from '../../modules/reader/index.js'
import type { Sketch } from '../../modules/sketches/index.js' // codegraph: wire knows what a sketch holds
import { Button, Problem, ThemeSwitch, Waiting } from '../design-system/kit.js'
import { MapCanvas, type Together } from '../components/map-canvas.js' // codegraph: wire draws the map
import { walk } from '../components/map-layout.js'
import { AgentWindow } from '../components/agent-window.js' // codegraph: wire shows what the agent is doing
import { BranchPicker } from '../components/branch-picker.js' // codegraph: wire lets members pick a branch
import { CanvasMenu, type MenuItem } from '../components/canvas-menu.js' // codegraph: wire opens a menu
import { HandToAgent, proposalPrompt, sketchPrompt, type HandedOver } from '../components/hand-to-agent.js'
import { DesignView } from '../components/design-view.js'
import { PROPOSAL_PANEL_COVERS, ProposalPanel } from '../components/proposal-panel.js'
import { SketchEditor } from '../components/sketch-editor.js' // codegraph: wire lets members edit a sketch
import { fromWords, SketchLibrary } from '../components/sketch-library.js'
import { AgentFace } from '../components/together-layer.js' // codegraph: wire shows the agent's face
import { SuggestionBar } from '../components/suggestion-bar.js'
import { Trail } from '../components/trail.js' // codegraph: wire shows where on the map you are
import { OntologyMapView } from '../components/ontology-map/index.js'
import { MembersSheet } from '../components/members-sheet.js' // codegraph: wire lets members manage who is in
import { RevisionsPanel } from '../components/revisions-panel.js'
import { togetherOn, useRoom } from '../components/together.js' // codegraph: wire meets the others in the room
import { AGENT_COLOR, agentsAsOthers, useAgents, useFollowAgent, useLooking } from '../components/agents.js'

const SAVE_AFTER_MS = 500

/** The ids from the top of a card down to one inside it, or [] if it is not there. */
const pathTo = (card: { id: string; children: { id: string; children: unknown[] }[] }, id: string): string[] => {
  if (card.id === id) return [card.id]
  for (const child of card.children as (typeof card)[]) {
    const below = pathTo(child, id)
    if (below.length) return [card.id, ...below]
  }
  return []
}

/** The ids from the top of a card down to the first one inside it that
 *  answers, or [] if none does. */
const pathWhere = (card: { id: string; children: unknown[] }, test: (c: { id: string }) => boolean): string[] => {
  if (test(card)) return [card.id]
  for (const child of card.children as (typeof card)[]) {
    const below = pathWhere(child, test)
    if (below.length) return [card.id, ...below]
  }
  return []
}

const pointKey = (point: Point): string =>
  point.kind === 'live' ? 'live' : point.kind === 'branch' ? `branch:${point.name}` : `commit:${point.sha}`

/** A point in a repo's history, as the bar names it. */
const pointWords = (point: Point): string =>
  point.kind === 'branch' ? point.name.replace(/^origin\//, '') : point.kind === 'live' ? point.branch || 'your folder' : point.sha.slice(0, 7)

/** A proposal made from the sketch open: where it is, and how far built. */
type MadeFrom = { systemId: string; point: Point; built: number; of: number }

const builtOf = (progress: Progress): number => progress.items.filter((i) => i.state === 'built' || i.state === 'removed').length

/** What the bar keeps out of the way: things done now and then, not each visit. */
const BarMore = ({ items }: { items: MenuItem[] }) => {
  const opener = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const close = useCallback(() => setAt(null), [])
  return (
    <span className="map-more">
      <button
        ref={opener}
        type="button"
        className="ds-button ds-button--bare"
        aria-haspopup="menu"
        aria-expanded={at !== null}
        onClick={() => {
          const box = opener.current?.getBoundingClientRect()
          if (at || !box) setAt(null)
          else setAt({ x: box.width - 200, y: box.height + 6 })
        }}
      >
        More
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {at ? <CanvasMenu at={at} items={items} opener={opener} onClose={close} /> : null}
    </span>
  )
}

/** One project's canvas: its map, read from the code, zoomed through level
 *  by level, with the proposal on a branch drawn over it; and the sketches
 *  kept with it, drawn on the same surface. */
export const CanvasPage = ({ projectId, onLeave }: { projectId: string; onLeave: () => void }) => {
  const [shown, setShown] = useState<MapShown | null>(null)
  const [path, setPath] = useState<string[]>([projectId])
  const [points, setPoints] = useState<Record<string, Point>>({})
  const [choices, setChoices] = useState<Point[]>([])
  const [problem, setProblem] = useState('')
  const [showProblems, setShowProblems] = useState(false)
  const [showProposal, setShowProposal] = useState(false)
  const [follow, setFollow] = useState(true)
  const followed = useRef('')

  const [library, setLibrary] = useState(false)
  const [sketches, setSketches] = useState<SketchListed[]>([])
  const [sketch, setSketch] = useState<Sketch | null>(null)
  const [mockups, setMockups] = useState<Record<string, string>>({})
  const [sketchPath, setSketchPath] = useState<string[]>([])
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef<Sketch | null>(null)

  // The annotations over the map: kept as they change, with a history of their
  // own to undo, since the map itself never changes here. Undoing takes back only
  // what that step changed, whatever others have done since.
  const [mapLayers, setMapLayers] = useState<Layer[]>([])
  const layersPast = useRef<{ before: Layer[]; after: Layer[] }[]>([])
  const layersFuture = useRef<{ before: Layer[]; after: Layer[] }[]>([])
  const layersStep = useRef<{ step: string; at: number }>({ step: '', at: 0 })
  const layersNow = useRef<Layer[]>([])
  layersNow.current = mapLayers
  const layersSaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const layersSeen = useRef<Layer[]>([])
  /** The points of every map being looked at, for saying which map things are on. */
  const atNow = useRef<Record<string, Point>>({})
  /** The maps a save still to happen was drawn on, so it lands on those, whatever
   *  is being looked at by the time it goes. */
  const layersAt = useRef<Record<string, Point>>({})
  const saveLayersNow = async (): Promise<void> => {
    layersSaving.current = null
    const sent = layersNow.current
    const merged = await window.codegraph.saveAnnotations(projectId, sent, layersAt.current, layersSeen.current)
    // Seen only counts once this window has it. If more was drawn meanwhile, the
    // next save still works from the older one, so nothing reads as taken away.
    if (layersNow.current !== sent) return
    layersSeen.current = merged
    if (!sameDoc(merged, sent)) setMapLayers(merged)
  }
  const keepLayers = (next: Layer[]): void => {
    setMapLayers(next)
    layersNow.current = next
    layersAt.current = atNow.current
    if (layersSaving.current) clearTimeout(layersSaving.current)
    layersSaving.current = setTimeout(() => void saveLayersNow(), SAVE_AFTER_MS)
  }
  const flushLayers = async (): Promise<void> => {
    if (!layersSaving.current) return
    clearTimeout(layersSaving.current)
    await saveLayersNow()
  }
  const changeLayers = (next: Layer[], step = ''): void => {
    const joins =
      step === 'join' || (step !== '' && layersStep.current.step === step && Date.now() - layersStep.current.at < 900)
    const open = layersPast.current.at(-1)
    if (joins && open) layersPast.current = [...layersPast.current.slice(0, -1), { before: open.before, after: next }]
    else {
      layersPast.current = [...layersPast.current.slice(-199), { before: layersNow.current, after: next }]
      layersFuture.current = []
    }
    layersStep.current = { step, at: Date.now() }
    keepLayers(next)
  }

  // Where people have moved the map's cards and its wires' sentences, kept beside
  // the map: the code says nothing about where anything sits.
  const [spots, setSpots] = useState<Arrangement>([])
  const spotsSeen = useRef<Arrangement>([])
  const spotsNow = useRef<Arrangement>([])
  /** One save at a time. A save still on its way is this window's own, so the
   *  next one waits for it and works from what it kept: otherwise a card put back
   *  straight after a drag reads as someone else having moved it, and stays. */
  const spotsSaving = useRef<Promise<void>>(Promise.resolve())
  const spotsLast = useRef<Arrangement>([])
  const saveSpotsNow = async (next: Arrangement): Promise<void> => {
    // Moved again since: the save queued behind this one carries it.
    if (spotsLast.current !== next) return
    const merged = await window.codegraph.saveArrangement(projectId, next, atNow.current, spotsSeen.current)
    spotsSeen.current = merged
    if (spotsLast.current !== next) {
      // Moved again while it went: keep those moves on top of what it brought.
      keepSpots(mergeItems(next, spotsNow.current, merged))
      return
    }
    if (spotsNow.current === next && !sameDoc(merged, next)) {
      spotsNow.current = merged
      setSpots(merged)
    }
  }
  const keepSpots = (next: Arrangement): void => {
    setSpots(next)
    spotsNow.current = next
    spotsLast.current = next
    spotsSaving.current = spotsSaving.current.then(() => saveSpotsNow(next)).catch(() => undefined)
  }
  const rearrange = (moves: Arrangement, letGo: string[] = []): void => keepSpots(forgetting(movedTo(spots, moves), letGo))
  const forget = (ids: string[]): void => keepSpots(forgetting(spots, ids))

  const loadPlaces = useCallback(async (): Promise<void> => {
    const [layers, places] = await Promise.all([
      window.codegraph.showAnnotations(projectId, atNow.current),
      window.codegraph.showArrangement(projectId, atNow.current),
    ])
    // A save on its way will take in whatever this brought, so leave it be.
    if (!layersSaving.current) {
      layersSeen.current = layers
      layersNow.current = layers
      setMapLayers(layers)
    }
    spotsSeen.current = places
    spotsNow.current = places
    setSpots(places)
  }, [projectId])

  const pointsNow = useRef(points)
  pointsNow.current = points
  const load = useCallback(
    async (at: Record<string, Point>): Promise<void> => {
      try {
        setShown(await window.codegraph.showMap(projectId, at))
      } catch {
        setProblem('That project could not be read.')
      }
    },
    [projectId],
  )

  const loadSketches = useCallback(async (): Promise<void> => {
    setSketches(await window.codegraph.listSketches(projectId))
  }, [projectId])

  useEffect(() => {
    void load({})
    void loadSketches()
  }, [load, loadSketches])

  // The map follows the code: an edit, a checkout, a commit, or an agent
  // saying where it is redraws it.
  useEffect(
    () =>
      window.codegraph.watchProject(projectId, () => {
        void load(pointsNow.current)
      }),
    [projectId, load],
  )

  // Undo and redo for the map's annotations, while the map is what is shown:
  // from the keys, and from the rail.
  const onMap = !sketch
  const stepLayers = useRef<(back: boolean) => boolean>(() => false)
  stepLayers.current = (back: boolean): boolean => {
    const from = back ? layersPast : layersFuture
    const to = back ? layersFuture : layersPast
    const step = from.current.at(-1)
    if (!step) return false
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, step]
    layersStep.current = { step: '', at: 0 }
    keepLayers(back ? undoStep(step.before, step.after, layersNow.current) : undoStep(step.after, step.before, layersNow.current))
    return true
  }
  useEffect(() => {
    if (!onMap) return
    const keys = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      const back = key === 'z' && !event.shiftKey
      const forward = key === 'y' || (key === 'z' && event.shiftKey)
      if (!back && !forward) return
      if (stepLayers.current(back)) event.preventDefault()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [onMap])

  const trail = shown ? walk(shown.card, path) : []
  /** The repo being looked at: the software system opened, or, inside one
   *  kept in several repos, the repo of the container opened (ADR 0028). */
  const joinedOpen = trail[1] && shown && trail[1].kind === 'software system' && !shown.systems.some((s) => s.id === trail[1]!.id) ? trail[1] : undefined
  const system: { id: string; name: string } | undefined = joinedOpen
    ? shown?.systems.find((s) => s.id === trail[2]?.repo)
    : trail[1]
  const systemShown = shown?.systems.find((s) => s.id === system?.id)
  const working: SystemShown | undefined = shown?.systems.find((s) => s.agent)
  /** The software system whose branch the bar shows: the one opened, or at
   *  the project level the only one the project has. With more than one,
   *  each software system's card carries its own, and the bar says so. */
  const onlySystem = shown?.systems.length === 1 && shown.systems[0]!.reach === 'open' ? shown.systems[0] : undefined
  const branchSystem: { id: string; name: string } | undefined = system ?? onlySystem
  const branchShown = shown?.systems.find((s) => s.id === branchSystem?.id)

  // Which maps are being looked at. When that changes, so do their layouts and
  // notes: each branch keeps its own (ADR 0019).
  const reachable = shown?.systems.filter((s) => s.reach === 'open') ?? []
  const mapsSaid = reachable.map((s) => `${s.id}@${s.mapKey}`).join(',')
  useEffect(() => {
    if (!shown) return
    atNow.current = Object.fromEntries(reachable.map((s) => [s.id, s.point]))
    // Steps taken on another map cannot be undone on this one.
    layersPast.current = []
    layersFuture.current = []
    void flushLayers().then(loadPlaces)
  }, [mapsSaid, shown === null, loadPlaces])

  // A change made by someone else reaches this window.
  const sketchNow = useRef<Sketch | null>(null)
  const refreshSketch = useRef<(id: string) => void>(() => undefined)
  useEffect(
    () =>
      window.codegraph.heardChange((what) => {
        if (what.projectId !== projectId) return
        if (what.path.includes('/sketches/')) {
          void loadSketches()
          const id = what.path.split('/').pop() ?? ''
          if (sketchNow.current?.id === id) refreshSketch.current(id)
          return
        }
        if (what.path.includes('/maps/')) void loadPlaces()
        else void load(pointsNow.current)
      }),
    [projectId, load, loadPlaces, loadSketches],
  )

  // GitHub maps refresh about once a minute, so a branch that moved on shows it.
  const online = shown?.online ?? false
  useEffect(() => {
    if (!online) return
    const every = setInterval(() => {
      void window.codegraph.refreshGithub(projectId).then(() => load(pointsNow.current))
    }, 60_000)
    return () => clearInterval(every)
  }, [online, projectId, load])

  // A new software system starts from nothing; the same one keeps what it
  // showed until its branches are read again, so the bar never blinks.
  useEffect(() => setChoices([]), [branchSystem?.id])
  useEffect(() => {
    if (!branchSystem || sketch) return
    void window.codegraph.listPoints(projectId, branchSystem.id).then(setChoices)
  }, [projectId, branchSystem?.id, sketch === null, shown])

  // Wherever the agent says it is working, the canvas goes too, unless the
  // person has said not to follow.
  useEffect(() => {
    const agent = working?.agent
    if (!shown || !agent || !follow || sketch || agent.card === followed.current) return
    followed.current = agent.card
    const to = pathTo(shown.card, agent.card)
    if (to.length > 1) setPath(to.slice(0, -1))
  }, [shown, working?.agent?.card, follow, sketch])

  /** Moves the repo's folder onto the branch being looked at; the map then
   *  reads the folder again, now on that branch. */
  const [switching, setSwitching] = useState(false)
  const [switchProblem, setSwitchProblem] = useState('')
  const switchFolder = async (): Promise<void> => {
    if (!branchSystem || branchShown?.point.kind !== 'branch') return
    setSwitching(true)
    setSwitchProblem('')
    const name = branchShown.point.name
    const done = await window.codegraph.switchBranch(projectId, branchSystem.id, name)
    setSwitching(false)
    if (!done.ok) {
      setSwitchProblem(done.problem)
      return
    }
    await window.codegraph.chooseBranch(projectId, branchSystem.id, name.replace(/^origin\//, ''))
    const next = { ...points }
    delete next[branchSystem.id]
    setPoints(next)
    await load(next)
  }

  /** Reads a software system at another branch or commit. A branch picked
   *  is where its map opens next time; a commit is a look back. */
  const pickFor = async (systemId: string, point: Point): Promise<void> => {
    setSwitchProblem('')
    const named = point.kind === 'branch' ? point.name : point.kind === 'live' ? point.branch : ''
    if (named) void window.codegraph.chooseBranch(projectId, systemId, named)
    const next = { ...pointsNow.current, [systemId]: point }
    setPoints(next)
    await load(next)
  }
  const pickPoint = async (point: Point): Promise<void> => {
    if (branchSystem) await pickFor(branchSystem.id, point)
  }

  // Every software system's branches, for the branch on each one's card.
  const [branchesOf, setBranchesOf] = useState<Record<string, Point[]>>({})
  const systemIds = shown?.systems.map((s) => s.id).join(',') ?? ''
  useEffect(() => {
    if (!shown || sketch) return
    for (const s of shown.systems)
      void window.codegraph.listPoints(projectId, s.id).then((found) => setBranchesOf((all) => ({ ...all, [s.id]: found })))
  }, [projectId, systemIds, sketch === null, shown])

  // A sketch is kept as it is drawn: each change waits a moment for the
  // next, then goes to disk. What others have changed in the meantime stays.
  const seenSketch = useRef<Sketch | null>(null)
  const saveNow = async (): Promise<void> => {
    const sent = latest.current
    if (!sent) return
    const merged = await window.codegraph.saveSketch(sent, seenSketch.current ?? undefined)
    // Seen only counts once this window has it, or newer work reads as undoing it.
    if (latest.current !== sent) return
    seenSketch.current = merged
    if (sketchNow.current?.id === merged.id && !(sameDoc(merged.root, sent.root) && sameDoc(merged.layers, sent.layers) && merged.name === sent.name)) {
      latest.current = merged
      setSketch(merged)
    }
  }
  const saveSoon = (next: Sketch): void => {
    latest.current = next
    if (saving.current) clearTimeout(saving.current)
    saving.current = setTimeout(() => {
      saving.current = null
      // The list shows what this computer kept, even if the online side
      // turned it down this time.
      void saveNow().finally(() => loadSketches())
    }, SAVE_AFTER_MS)
  }
  const flush = async (): Promise<void> => {
    if (!saving.current) return
    clearTimeout(saving.current)
    saving.current = null
    // Kept on this computer either way; what the online side turned down goes
    // up later. Leaving the sketch does not wait on it.
    await saveNow().catch(() => undefined)
    void loadSketches()
  }
  sketchNow.current = sketch
  refreshSketch.current = (id) => {
    if (saving.current) return
    void window.codegraph.openSketch(projectId, id).then((opened) => {
      if (!opened || saving.current || sketchNow.current?.id !== id) return
      const now = sketchNow.current
      if (sameDoc(opened.sketch.root, now.root) && sameDoc(opened.sketch.layers, now.layers) && opened.sketch.name === now.name) return
      seenSketch.current = opened.sketch
      setSketch(opened.sketch)
      setMockups(opened.mockups)
    })
  }

  useEffect(
    () => () => {
      void flush()
    },
    [],
  )

  const openOne = async (id: string): Promise<void> => {
    await flush()
    const opened = await window.codegraph.openSketch(projectId, id)
    if (!opened) return
    seenSketch.current = opened.sketch
    setSketch(opened.sketch)
    setMockups(opened.mockups)
    setSketchPath([opened.sketch.root.id])
    setLibrary(false)
  }

  /** What a snapshot is named after: the branch the map is read from, or
   *  the project when there is none to name. */
  const snapshotOf = (): string => {
    const at = branchShown?.point
    if (at?.kind === 'branch') return at.name
    if (at?.kind === 'commit') return at.sha.slice(0, 7)
    const live = choices.find((c) => c.kind === 'live')
    return (live?.kind === 'live' && live.branch) || shown?.card.name || 'Map'
  }
  const today = (): string => {
    const d = new Date()
    const two = (n: number): string => String(n).padStart(2, '0')
    return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${two(d.getFullYear() % 100)}`
  }

  // One click starts one sketch: clicks while it is on its way start no more.
  const starting = useRef(false)
  const startOne = async (fromMap: boolean, folderId = '', opening?: { name: string; path: string[] }): Promise<void> => {
    if (starting.current) return
    starting.current = true
    try {
      const name = opening ? `${opening.name} (sketch ${today()})` : fromMap ? `${snapshotOf()} (sketch ${today()})` : 'New sketch'
      // A snapshot says which branch and commit it was copied from.
      const liveBranch = choices.find((c): c is Extract<Point, { kind: 'live' }> => c.kind === 'live')?.branch
      const at = branchShown
        ? { systemId: branchShown.id, point: branchShown.point.kind === 'live' && !branchShown.point.branch && liveBranch ? { kind: 'live' as const, branch: liveBranch } : branchShown.point }
        : undefined
      const started = await window.codegraph.startSketch(projectId, name, fromMap && shown ? shown.card : undefined, fromMap ? at : undefined)
      // Started inside a folder, it is kept there.
      if (folderId) await window.codegraph.fileSketch(projectId, started.id, folderId)
      await loadSketches()
      await openOne(started.id)
      // A sketch from the map opens at the level the person was looking at, or the one asked for.
      if (fromMap) setSketchPath(walk(started.root, opening?.path ?? path).map((c) => c.id))
    } finally {
      starting.current = false
    }
  }

  const deleteOne = async (id: string): Promise<void> => {
    await window.codegraph.deleteSketch(projectId, id)
    if (sketch?.id === id) setSketch(null)
    await loadSketches()
  }

  const backToMap = async (): Promise<void> => {
    await flush()
    setSketch(null)
  }

  const changed = (next: Sketch): void => {
    setSketch(next)
    saveSoon(next)
  }

  const addMockup = async (cardId: string): Promise<void> => {
    if (!sketch) return
    const added = await window.codegraph.addMockup(projectId, sketch.id, cardId)
    if (!added.ok) return
    setMockups((m) => ({ ...m, [cardId]: added.url }))
    const setOn = (card: Sketch['root']): Sketch['root'] =>
      card.id === cardId ? { ...card, mockup: added.name } : { ...card, children: card.children.map(setOn) }
    changed({ ...sketch, root: setOn(sketch.root) })
  }

  // Who else is on this project, and what can be done here.
  const me = shown?.me ?? ''
  const room = useRoom(online ? `project:${projectId}` : '', me, window.codegraph)
  const canDraw = !online || (shown?.role !== 'viewer' && shown?.role !== null && shown?.role !== undefined)
  const sharedMaps = Object.fromEntries(reachable.filter((s) => !s.mapKey.startsWith('local:')).map((s) => [s.id, s.mapKey]))
  const sharedSaid = JSON.stringify(sharedMaps)
  useEffect(() => {
    room.say({ maps: sharedMaps, sketch: sketch?.id ?? '', dragging: [] })
  }, [sharedSaid, sketch?.id])
  const inSystem = (cardId: string): SystemShown | undefined => shown?.systems.find((s) => cardId === s.id || cardId.startsWith(`${s.id}/`))
  const thereWith = room.people.filter((p) => {
    if (sketch) return p.where.sketch === sketch.id
    if (p.where.sketch) return false
    const in_ = inSystem(p.where.inside ?? '')
    if (!in_) return true
    return p.where.maps?.[in_.id] !== undefined && p.where.maps[in_.id] === sharedMaps[in_.id]
  })
  const others = thereWith.map((p) => ({ id: p.id, name: p.name, color: p.color, inside: p.where.inside ?? '', ...(p.where.x !== undefined ? { x: p.where.x } : {}), ...(p.where.y !== undefined ? { y: p.where.y } : {}), dragging: p.where.dragging ?? [] }))
  // An agent drawing on this project's sketches from outside the app: what it
  // drew, its cursor on the sketch open here, and where else it is drawing.
  const agents = useAgents(projectId, () => {
    void loadSketches()
    if (sketchNow.current) refreshSketch.current(sketchNow.current.id)
  }, window.codegraph)
  const agentHere = sketch ? agents.find((a) => a.sketchId === sketch.id) : undefined
  const agentElsewhere = agents.find((a) => a.sketchId !== sketch?.id)
  useFollowAgent(agentHere, sketch?.root ?? null, setSketchPath)
  const onLooking = useLooking(sketch ? { library: projectId, id: sketch.id, name: sketch.name, trail: walk(sketch.root, sketchPath).map((c) => c.name) } : null, window.codegraph)
  const focusId = (sketch ? walk(sketch.root, sketchPath) : trail).at(-1)?.id ?? ''
  // The ? in the corner marks the level on the board.
  const focusLevel = levelInside((sketch ? walk(sketch.root, sketchPath) : trail).at(-1)?.level)
  useEffect(() => showLevel(focusLevel), [focusLevel])
  useEffect(() => () => showLevel(-1), [])
  const focusSystem = sketch ? undefined : inSystem(focusId)
  const board = !online ? '' : sketch ? `sketch:${sketch.id}` : focusSystem ? (sharedMaps[focusSystem.id] ? `${focusSystem.id}@${sharedMaps[focusSystem.id]}` : '') : 'project'
  const together: Together | undefined = online || sketch
    ? togetherOn({
        board,
        room,
        me,
        others: sketch ? [...others, ...agentsAsOthers(agents, sketch.id)] : others,
        onGo: (inside) => {
          if (sketch) {
            const to = pathTo(sketch.root, inside)
            if (to.length) setSketchPath(to)
          } else if (shown) {
            const to = pathTo(shown.card, inside)
            if (to.length) setPath(to)
          }
        },
      })
    : undefined
  if (together && sketch) together.onLooking = onLooking
  /** Moving things on a local map is always this member's own to do. */
  const canMoveHere = canDraw || (focusSystem !== undefined && !sharedMaps[focusSystem.id])
  const [showRevisions, setShowRevisions] = useState(false)
  // The project's short name, which an agent names it by, and how to connect one.
  const [shortName, setShortName] = useState('')
  const sketchOpen = sketch !== null
  useEffect(() => {
    if (!sketchOpen || shortName) return
    void window.codegraph.listProjects().then((all) => setShortName(all.find((p) => p.id === projectId)?.shortName ?? ''))
  }, [sketchOpen, shortName, projectId])
  const [agentSetUp, setAgentSetUp] = useState<AgentConnection | null | false>(false)
  const showAgentSetUp = async (): Promise<void> => {
    setAgentSetUp(null)
    setAgentSetUp(await window.codegraph.connectAgent())
  }
  const [showMembers, setShowMembers] = useState(false)
  const [showDesign, setShowDesign] = useState(false)
  const [showOntology, setShowOntology] = useState(false)
  const closeOntology = useCallback(() => setShowOntology(false), [])
  const closeDesign = useCallback(() => setShowDesign(false), [])
  // An agent at work on a UI block opens the design view to it, live, once
  // each time it names another; closing the view is respected until then.
  const agentBlock = !sketch && follow && working && working.id === systemShown?.id ? (working.agent?.uiBlock ?? '') : ''
  const followedBlock = useRef('')
  useEffect(() => {
    if (agentBlock === followedBlock.current) return
    followedBlock.current = agentBlock
    if (agentBlock) setShowDesign(true)
  }, [agentBlock])
  const design = sketch ? null : (systemShown?.design ?? null)
  const uiBlocks = sketch ? [] : (systemShown?.uiBlocks ?? [])
  const recipes = sketch ? [] : (systemShown?.recipes ?? [])
  // Every software system has a design page, even one with nothing in it
  // yet: that page says how to start one.
  const hasDesign = !sketch && systemShown !== undefined

  const sketchTrail = sketch ? walk(sketch.root, sketchPath) : []
  const showing = sketch ? sketchTrail : trail
  const goTo = (i: number): void => (sketch ? setSketchPath(sketchPath.slice(0, i + 1)) : setPath(path.slice(0, i + 1)))
  const problems = systemShown?.problems ?? []
  const progress = systemShown?.proposal ?? null
  const builtCount = progress ? progress.items.filter((i) => i.state === 'built' || i.state === 'removed').length : 0

  const branchName = branchShown?.point.kind === 'branch' ? branchShown.point.name.replace(/^origin\//, '') : branchShown?.point.kind === 'live' ? (branchShown.point.branch ?? '') : ''
  const proposalSketch = progress?.sketch ? sketches.find((s) => s.name === progress.sketch) : undefined
  /** The level a card of the proposal is drawn on, to go and look at it. */
  const goToItem = (id: string): void => {
    if (!shown) return
    const to = pathWhere(shown.card, (c) => c.id === id || c.id.endsWith(`/${id}`))
    if (to.length > 1) setPath(to.slice(0, -1))
  }
  const fromSaid = sketch?.from ? fromWords(sketch.from) : ''

  // Handing a sketch over leaves a trace: once its words are copied the button
  // waits, and once a proposal is made from it, the button is that proposal.
  const [handedOff, setHandedOff] = useState<Record<string, boolean>>({})
  const [madeElsewhere, setMadeElsewhere] = useState<MadeFrom | null>(null)
  // A proposal is mostly built on a branch of its own, while the map reads the
  // main line: those branches are read to find the one made from this sketch.
  const elsewhereSaid = sketch && shown ? shown.systems.map((s) => `${s.id}:${s.proposalsElsewhere.join('|')}`).join(',') : ''
  useEffect(() => {
    setMadeElsewhere(null)
    if (!sketch || !shown || !shown.systems.some((s) => s.proposalsElsewhere.length)) return
    let live = true
    void (async () => {
      for (const s of shown.systems)
        for (const name of s.proposalsElsewhere.slice(0, 3)) {
          const point: Point = { kind: 'branch', name, where: name.startsWith('origin/') ? 'cloud' : 'local' }
          const there = await window.codegraph.showMap(projectId, { ...pointsNow.current, [s.id]: point }).catch(() => null)
          const found = there?.systems.find((x) => x.id === s.id)?.proposal
          if (!live) return
          if (found && found.sketch === sketchNow.current?.name) {
            setMadeElsewhere({ systemId: s.id, point, built: builtOf(found), of: found.items.length })
            return
          }
        }
    })()
    return () => {
      live = false
    }
  }, [sketch?.id, elsewhereSaid])
  const madeHere = sketch ? shown?.systems.find((s) => s.proposal && s.proposal.sketch === sketch.name) : undefined
  const made: MadeFrom | null = madeHere?.proposal
    ? { systemId: madeHere.id, point: madeHere.point, built: builtOf(madeHere.proposal), of: madeHere.proposal.items.length }
    : madeElsewhere
  const goToProposal = async (to: MadeFrom): Promise<void> => {
    await backToMap()
    const now = shown?.systems.find((s) => s.id === to.systemId)?.point
    if (!now || pointKey(now) !== pointKey(to.point)) await pickFor(to.systemId, to.point)
    setPath([projectId, to.systemId])
    setShowProposal(true)
  }
  const handed: HandedOver | null = made
    ? { words: `Proposal on ${pointWords(made.point)}`, built: made.built, of: made.of, onGo: () => void goToProposal(made) }
    : null

  // The proposal's list covers the right of the board, so the map centres
  // clear of it.
  const proposalCover = !sketch && showProposal && progress ? { cover: { right: PROPOSAL_PANEL_COVERS + 16 } } : {}

  const moreItems: MenuItem[] = online
    ? [
        { name: 'Members', act: () => setShowMembers(true) },
        { name: 'History', act: () => setShowRevisions(!showRevisions) },
      ]
    : []

  // The branch slot holds its place at every level, so nothing in the bar jumps
  // as a person goes in and out: the branch, a word on where to pick one, or on
  // a sketch, where it was copied from.
  const canSwitch = !sketch && branchShown?.point.kind === 'branch' && Boolean(branchShown.path)
  const branchSlot = sketch ? (
    fromSaid ? (
      <span className="map-from" title={`${sketch.from}. A copy of the map as it was then; the code may have moved on since.`}>
        {fromSaid}
      </span>
    ) : null
  ) : branchSystem && branchShown ? (
    <span className={canSwitch ? 'map-branch-slot map-branch-slot--joined' : 'map-branch-slot'}>
      <BranchPicker system={branchSystem.name} points={choices} point={branchShown.point} folder={Boolean(branchShown.path)} onPick={(p) => void pickPoint(p)} />
      {canSwitch && branchShown.point.kind === 'branch' ? (
        <Button onClick={() => void switchFolder()} disabled={switching}>
          {switching ? 'Opening…' : `Open ${branchShown.point.name.replace(/^origin\//, '')} in your folder`}
        </Button>
      ) : null}
    </span>
  ) : shown && shown.systems.length > 1 && trail.length === 1 ? (
    <span className="map-branch-slot map-branch-slot--quiet">Pick a software system to choose its branch</span>
  ) : joinedOpen && trail.length === 2 ? (
    <span className="map-branch-slot map-branch-slot--quiet">Each container shows its repo and branch</span>
  ) : null

  return (
    <div className={sketch ? 'map-page map-page--sketch' : 'map-page'}>
      <div className="map-bar">
        {sketch ? (
          <Button look="bare" onClick={() => void backToMap()}>
            ← Map
          </Button>
        ) : (
          <Button look="bare" onClick={onLeave}>
            ← Projects
          </Button>
        )}
        {sketch ? (
          <>
            <span className="map-mode-chip" title="A drawing of a change. Nothing on it is read from the code.">
              <Pencil size={12} aria-hidden="true" />
              Sketch
            </span>
            <input
              className="map-sketch-name"
              aria-label="Sketch name"
              readOnly={!canDraw}
              style={{ width: `${Math.min(Math.max(sketch.name.length + 2, 12), 44)}ch` }}
              value={sketch.name}
              onChange={(e) => changed({ ...sketch, name: e.target.value })}
            />
          </>
        ) : null}
        <Trail
          steps={showing.map((card) => ({ id: card.id, name: card.name, level: card.level, kind: card.kind }))}
          onGo={(i) => {
            setShowDesign(false)
            goTo(i)
          }}
          then={showDesign && hasDesign ? 'Design system' : ''}
        />
        <div className="map-bar-end">
          {/* Who is here, members and agents alike. */}
          {online ? (
            <span className="together-bar" aria-label="Who is here">
              {room.people.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={thereWith.includes(p) ? 'together-face' : 'together-face together-face--away'}
                  style={{ background: p.color }}
                  title={thereWith.includes(p) ? `${p.name} is here. Click to go to them.` : `${p.name} is looking at something else.`}
                  onClick={() => {
                    if (p.where.sketch) void openOne(p.where.sketch)
                    else if (p.where.inside && shown) {
                      setSketch(null)
                      const to = pathTo(shown.card, p.where.inside)
                      if (to.length) setPath(to)
                    }
                  }}
                >
                  {p.name}
                </button>
              ))}
            </span>
          ) : null}
          {agentHere ? <AgentFace who={agentHere.who} /> : null}
          {!sketch && problems.length > 0 ? (
            <button type="button" className="map-count" onClick={() => setShowProblems(!showProblems)}>
              {problems.length === 1
                ? '1 thing in this repo the map could not place'
                : `${problems.length} things in this repo the map could not place`}
            </button>
          ) : null}

          {/* Where the map is read from. */}
          {branchSlot}

          {/* What is being built, and by whom. */}
          {!sketch && systemShown?.proposalsElsewhere.length ? (
            <button
              type="button"
              className="map-notice"
              onClick={() => void pickPoint({ kind: 'branch', name: systemShown.proposalsElsewhere[0]!, where: systemShown.proposalsElsewhere[0]!.startsWith('origin/') ? 'cloud' : 'local' })}
            >
              {systemShown.proposalsElsewhere.length === 1 ? `1 proposal being built on ${systemShown.proposalsElsewhere[0]!.replace(/^origin\//, '')}` : `${systemShown.proposalsElsewhere.length} proposals being built`}
            </button>
          ) : null}
          {!sketch && systemShown?.sketchMoved ? <span className="map-notice map-notice--plain">The sketch has changed since this was started</span> : null}
          {agentElsewhere ? (
            <button
              type="button"
              className="map-notice map-notice--agent"
              title={`Open the sketch to watch ${agentElsewhere.who} draw it`}
              onClick={() => void openOne(agentElsewhere.sketchId)}
            >
              <span className="map-agent-dot" style={{ color: AGENT_COLOR }} aria-hidden="true" />
              {agentElsewhere.who} is drawing in “{agentElsewhere.sketchName}” · Watch
            </button>
          ) : null}
          {!sketch && progress ? (
            <button
              type="button"
              className={progress.built ? 'map-proposal map-proposal--built' : 'map-proposal'}
              aria-expanded={showProposal}
              onClick={() => setShowProposal(!showProposal)}
            >
              <span>{progress.built ? 'Proposal built' : 'Proposal'}</span>
              <span className="map-proposal-meter" aria-hidden="true">
                <span style={{ width: `${progress.items.length ? (builtCount / progress.items.length) * 100 : 100}%` }} />
              </span>
              <span>
                {builtCount} of {progress.items.length} built
              </span>
            </button>
          ) : null}
          {!sketch && working ? (
            <label className="map-follow">
              <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
              Follow the agent
            </label>
          ) : null}
          {sketch ? (
            <HandToAgent
              prompt={sketchPrompt(sketch.name, shortName)}
              onSetUp={() => void showAgentSetUp()}
              waiting={Boolean(handedOff[sketch.id])}
              onCopied={() => setHandedOff((all) => ({ ...all, [sketch.id]: true }))}
              handed={handed}
            />
          ) : null}

          {/* The same few, in the same places, on every level. */}
          {hasDesign ? (
            <button
              type="button"
              className="ds-button ds-button--bare map-bar-toggle"
              aria-pressed={showDesign}
              onClick={() => setShowDesign(!showDesign)}
            >
              Design system
            </button>
          ) : null}
          {!sketch ? (
            <button type="button" className="ds-button ds-button--bare map-bar-toggle" aria-pressed={showOntology} onClick={() => setShowOntology(!showOntology)}>
              Ontology map
            </button>
          ) : null}
          <button
            type="button"
            className={sketch ? 'map-sketching' : 'ds-button map-sketches'}
            aria-expanded={library}
            title={sketch ? `Working on ${sketch.name}` : undefined}
            onClick={() => setLibrary(!library)}
          >
            <span>Project sketches</span>
            {sketches.length ? <span className="map-sketching-count">{sketches.length}</span> : null}
          </button>
          {moreItems.length ? <BarMore items={moreItems} /> : null}
          <ThemeSwitch />
        </div>
      </div>
      <div className="map-body">
        {problem ? (
          <Problem>{problem}</Problem>
        ) : sketch ? (
          canDraw ? (
            <SketchEditor
              key={sketch.id}
              sketch={sketch}
              mockups={mockups}
              path={sketchPath}
              onPath={setSketchPath}
              onChange={changed}
              onAddMockup={(cardId) => void addMockup(cardId)}
              {...(together ? { together } : {})}
              act={window.codegraph}
            />
          ) : (
            <MapCanvas
              key={sketch.id}
              root={sketch.root as never}
              path={sketchPath}
              onPath={setSketchPath}
              annotating={{ layers: sketch.layers ?? [], onChange: () => undefined, frozen: true }}
              {...(together ? { together } : {})}
            />
          )
        ) : !shown ? (
          <Waiting what="Reading the code…" slow="Still reading. A big repo takes a while the first time." />
        ) : (
          <MapCanvas
            root={shown.card}
            path={path}
            onPath={setPath}
            rearranging={canMoveHere ? { spots, onMove: rearrange, onForget: forget } : { spots, onMove: () => undefined, onForget: () => undefined, frozen: true }}
            annotating={{
              layers: mapLayers,
              onChange: changeLayers,
              ...(canMoveHere ? {} : { frozen: true }),
              history: {
                canUndo: layersPast.current.length > 0,
                canRedo: layersFuture.current.length > 0,
                onUndo: () => void stepLayers.current(true),
                onRedo: () => void stepLayers.current(false),
              },
            }}
            {...(together ? { together } : {})}
            cardExtra={(card) => {
              // A container of a software system kept in several repos carries
              // its repo's branch, as a software system's card does.
              const at =
                card.level === 'system' ? shown.systems.find((s) => s.id === card.id) : card.repo ? shown.systems.find((s) => s.id === card.repo) : undefined
              if (!at || at.reach !== 'open' || !at.setUp || branchSystem?.id === at.id) return null
              return (
                <BranchPicker
                  system={at.name}
                  points={branchesOf[at.id] ?? []}
                  point={at.point}
                  onPick={(p) => void pickFor(at.id, p)}
                  compact
                />
              )
            }}
            agent={working?.agent ? { card: working.agent.card, words: working.agent.words } : null}
            {...(canDraw ? { onStartSketch: () => void startOne(true) } : {})}
            {...(canDraw
              ? {
                  handDrawn: {
                    onAdd: async (kind, spots) => {
                      const { id } = await window.codegraph.addToMap(projectId, kind, kind === 'person' ? 'New person' : 'New software system')
                      if (!id) return ''
                      const moves = spots(id)
                      if (moves.length) rearrange(moves)
                      await load(pointsNow.current)
                      return id
                    },
                    onRename: (id, name) => void window.codegraph.renameOnMap(projectId, id, name).then(() => load(pointsNow.current)),
                    onRemove: (ids) =>
                      void Promise.all(ids.map((id) => window.codegraph.removeFromMap(projectId, id))).then(() => load(pointsNow.current)),
                  },
                }
              : {})}
            {...proposalCover}
          />
        )}

        {switchProblem ? (
          <div className="map-switch-problem" role="alert">
            <span>{switchProblem}</span>
            <Button look="bare" onClick={() => setSwitchProblem('')}>
              Dismiss
            </Button>
          </div>
        ) : null}

        {!sketch && shown && trail.length === 1 && canDraw ? (
          <SuggestionBar
            suggestions={shown.suggestions}
            shallow={shown.card.children.filter((c) => c.kind === 'shallow software system')}
            onAgree={(name, sameAs) =>
              void window.codegraph.agreeShallowSystem(projectId, name, sameAs).then(() => load(points))
            }
          />
        ) : null}

        {!sketch && showProposal && progress ? (
          <ProposalPanel
            progress={progress}
            agent={systemShown?.agent ?? null}
            prompt={proposalPrompt(systemShown?.name ?? '', branchName)}
            onGoTo={goToItem}
            {...(proposalSketch ? { onOpenSketch: () => void openOne(proposalSketch.id) } : {})}
            {...(systemShown?.path && systemShown.point.kind === 'live'
              ? {
                  onDrop: async () => {
                    const done = await window.codegraph.dropProposal(projectId, systemShown.id)
                    if (!done.ok) return done.problem
                    setShowProposal(false)
                    await load(pointsNow.current)
                    return ''
                  },
                }
              : {})}
            onClose={() => setShowProposal(false)}
          />
        ) : null}

        {!sketch && showProblems && problems.length > 0 ? (
          <aside className="map-problems" aria-label="What the map could not place">
            <div className="ds-row" style={{ justifyContent: 'space-between' }}>
              <span className="ds-label">
                {problems.length === 1
                  ? '1 thing in this repo the map could not place'
                  : `${problems.length} things in this repo the map could not place`}
              </span>
              <Button look="bare" onClick={() => setShowProblems(false)}>
                Close
              </Button>
            </div>
            <ul>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </aside>
        ) : null}

        {showRevisions ? (
          <RevisionsPanel
            projectId={projectId}
            canRestore={canDraw}
            onRestored={() => {
              void load(pointsNow.current)
              void loadPlaces()
              void loadSketches()
              if (sketch) refreshSketch.current(sketch.id)
            }}
            onClose={() => setShowRevisions(false)}
          />
        ) : null}

        {agentSetUp !== false ? <AgentWindow connection={agentSetUp} onClose={() => setAgentSetUp(false)} act={window.codegraph} /> : null}

        {showMembers && shown ? <MembersSheet projectId={projectId} onClose={() => setShowMembers(false)} act={window.codegraph} /> : null}

        {showOntology ? (
          <OntologyMapView
            projectId={projectId}
            onClose={closeOntology}
            onSketchStore={(systemId, store) => {
              // Changing an entity's store is drawn on a sketch, opened in the database that keeps it (ADR 0020, ADR 0043).
              closeOntology()
              void startOne(true, '', { name: `Change ${store.path}`, path: [projectId, systemId, `${systemId}/container:${store.container}`] })
            }}
          />
        ) : null}

        {showDesign && hasDesign && systemShown ? (
          <DesignView
            design={design}
            uiBlocks={uiBlocks}
            recipes={recipes}
            agent={agentBlock ? { uiBlock: agentBlock, words: working?.agent?.words ?? '' } : null}
            onClose={closeDesign}
            onChange={
              systemShown.path && systemShown.point.kind === 'live'
                ? async (tokenId, value) => {
                    const done = await window.codegraph.changeToken(projectId, systemShown.id, tokenId, value)
                    if (done.ok) await load(pointsNow.current)
                    return done
                  }
                : undefined
            }
            why={
              !systemShown.path
                ? 'This repo is not on your computer, so its tokens can only be looked at here.'
                : 'You are looking at another point in its history. Choose the folder as it is now to change tokens.'
            }
          />
        ) : null}

        {(
          <SketchLibrary
            library={projectId}
            projectName={shown?.card.name ?? ''}
            shown={library}
            sketches={sketches}
            open={sketch?.id ?? ''}
            onOpen={(id) => void openOne(id)}
            canDraw={canDraw}
            {...(online ? { onCopy: (id: string) => void window.codegraph.copySketch(projectId, id) } : {})}
            onStartBlank={(folderId) => void startOne(false, folderId)}
            onStartFromMap={(folderId) => void startOne(true, folderId)}
            onFiled={() => void loadSketches()}
            onDelete={(id) => void deleteOne(id)}
            onClose={() => setLibrary(false)}
          />
        )}
      </div>
    </div>
  )
}
