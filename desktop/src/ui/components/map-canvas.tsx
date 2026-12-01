// codegraph: module map-canvas
// codegraph: front door boundsOf, Box, DrawnCard, MapCanvas, Placed, remember, remembered, sizeOf, Together, Tool, walk, WireStyle, wordsWidth
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react'
import { sentenceOf } from '../../modules/wording/index.js' // codegraph: wire reads a wire as a sentence
import { ArrowLeft } from 'lucide-react'
import { roomKey } from '../../modules/arrangements/schema.js' // codegraph: wire keeps where each room sits
import type { Layer } from '../../modules/annotations/index.js' // codegraph: wire knows what a layer of notes holds
import type { CardType } from '../../modules/card-types/schema.js' // codegraph: wire knows the card types it draws
import type { CardLook } from '../../modules/sketches/schema.js' // codegraph: wire knows what a card's look holds
import { addLayer, changeLayer, layerOf, placeAnnotation, removeLayer } from './annotation-edits.js' // codegraph: wire draws and changes notes and layers
import { AnnotationBar, AnnotationLayer, AnnotationPlacer, aroundBox, caughtBy, drawnAmong, drawnOn } from './annotation-layer.js'
import type { Seen } from '../../modules/agents/index.js' // codegraph: wire tells agents what is on screen
import { AnnotationLibrary, LayersPanel } from './annotation-library.js'
import { shapeOf } from './annotation-shapes.js'
import { IconPick } from './card-look-editor.js' // codegraph: wire lets members pick a card's icon
import { BLANK_LOOK, CARD_SHAPES, drawnShape, lookOf } from './card-looks.js' // codegraph: wire draws each card in its shape
import { meetOutline, textAreaOf } from './shape-outline.js' // codegraph: wire meets wires to the card's outline
import { addBend, dragPiece, joinsOf, nearestOn, pathOf, pieceOf, pointAlong, spotOn, squareBetween, squareRoute, takePieceOut, toOutlines, type EndRoom, type WireStyle } from './square-wires.js'
import { CanvasMenu, type MenuItem } from './canvas-menu.js' // codegraph: wire opens a menu on a card
import { SidePanel } from './side-panel.js' // codegraph: wire shows the picked card's details
import { CardPalette } from './card-palette.js' // codegraph: wire lets members add cards
import { hotkeyFor } from './hotkeys.js' // codegraph: wire turns key presses into actions
import { KeyList } from './key-list.js'
import { ContextBar, type Picking } from './context-bar.js' // codegraph: wire floats a bar over the picked card
import { isStore, KindGlyph, LookGlyph, kindClass, lookClass } from './kind-glyph.js' // codegraph: wire draws each card's icon
import {
  between,
  boundsOf,
  curve,
  deeper,
  endSlots,
  facing,
  headerHeight,
  holds,
  inBox,
  isFrame,
  keyOf,
  layOut,
  loopSides,
  openLevels,
  overlaps,
  reachingOpen,
  resized,
  roomAround,
  sentenceWidth,
  shallower,
  sideOf,
  sizeOf,
  spread,
  springy,
  walk,
  wirePath,
  wireThrough,
  type AnnoThing,
  type Box,
  type DrawnCard,
  type DrawnNote,
  type DrawnWire,
  type Grip,
  type Keep,
  type OpenLevel,
  type Placed,
  type Side,
  type Slots,
  type Spot,
  type WireShape,
} from './map-layout.js'
import { CardFace, Sentence, kindWords } from './map-faces.js'
import { Overview } from './overview.js' // codegraph: wire shows the whole map small
import { QuickAdd } from './quick-add.js' // codegraph: wire lets members add a card quickly
import { choicesIn, endsAtHub, hubOfWire, levelIn, levelInside, ownTypesAt, type Alignment, type Arrangement, type CardChoice } from './sketch-edits.js' // codegraph: wire knows what can go on each level
import { TogetherLayer, type Other } from './together-layer.js' // codegraph: wire draws other members on the map
import { ToolRail } from './tool-rail.js'
import { ZoomBar } from './zoom-bar.js' // codegraph: wire lets members zoom in and out

type View = { x: number; y: number; k: number }

export type Tool = 'pick' | 'pan' | 'area' | 'wire' | 'note'

/** What a sketch hands the canvas so a person can draw on it. Left out, the
 *  canvas only shows. Every change is to the level being worked on, the one
 *  last pressed, in that level's own space. */
export type Drawing = {
  /** Which level is being worked on now, by the card it is inside. */
  onLevel: (id: string) => void
  /** How much room an open card has, by the path to it. Joining makes it one
   *  step with the one before. */
  onRoom: (path: string[], room: Box, join?: boolean) => void
  pickedIds: string[]
  mockups: Record<string, string>
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onPick: (ids: string[]) => void
  /** Pins every card on a level where the canvas laid it out, so it stays. */
  onPin: (arrangement: Arrangement) => void
  /** A card of a kind, centred on a spot, wired from another card if given,
   *  or to a hub the way the hub's wire runs. Hands back the new card's id. */
  onPlace: (at: Spot, kind: string, from?: string, hub?: { into: boolean; kind: string }, look?: CardLook, shape?: WireStyle) => string
  onNote: (at: Spot) => string
  /** Puts things down where they were dragged. Joining makes the move one
   *  step with the one before, as when Alt and drag copied what it carries. */
  onMove: (moves: Arrangement, join?: boolean) => void
  /** Whether one card can be put inside another on this level, and putting it
   *  there: a card dragged and let go over another that can hold it goes in. */
  canInside?: (id: string, into: string) => boolean
  onInside?: (id: string, into: string) => void
  /** A wire between two cards, plugged into the sides given, if any. */
  onWire: (from: string, to: string, kind?: string, sides?: { from?: Side; to?: Side }, shape?: WireStyle) => string
  /** Points one end of a wire at a card, plugged into a side if given, and
   *  where along it as a share of it. */
  onRewire: (id: string, end: 'from' | 'to', card: string, side?: Side, share?: number) => void
  /** Where a right-angle wire turns, in the level's own space; none, and it
   *  finds its own way. Joining makes it one step with the one before. */
  onBend: (id: string, bends: Spot[] | undefined, join?: boolean) => void
  /** Draws one wire curved or at right angles, whatever the board draws the
   *  rest (ADR 0029). Joining makes it one step with the one before. */
  onWireShape?: (id: string, shape: WireStyle, join?: boolean) => void
  /** A card's name, a wire's words, or a note's words; or, for a card,
   *  what it is for. Writing the first words of something just made joins
   *  the step that made it, so one undo takes the whole thing away. */
  onText: (id: string, text: string, first?: boolean, field?: 'says') => void
  canPaste: boolean
  onCopy: (ids: string[]) => void
  onCut: (ids: string[]) => void
  /** Puts what Copy holds onto the level, near a spot if given, and hands
   *  back the new ids. */
  onPaste: (at?: Spot) => string[]
  /** Copies things where they are, and hands back the copies' ids. */
  onDuplicate: (ids: string[], by?: number) => string[]
  onPickAll: () => void
  onKind: (id: string, kind: string, look?: CardLook) => void
  /** How a card looks: its icon, shape and colour. */
  onLook: (id: string, look: CardLook) => void
  /** The types of card a person has saved, and changing them. */
  cardTypes: CardType[]
  onCardTypes: (types: CardType[]) => void
  onMockup: (id: string) => void
  /** The design of a store, or a database's stores, shown beside it on the
   *  board; left out where stores cannot be designed. */
  storeEditor?: (id: string, onClose: () => void) => ReactNode
  /** A field written straight onto a store's card. */
  onAddField?: (id: string, field: { name: string; holds: string }) => void
  onRemove: (ids: string[]) => void
  onAlign: (ids: string[], how: Alignment) => void
  /** Drawing over the map: cards of this level are not opened, since what
   *  is inside them is the agent's to decide. */
  floor?: string
  /** Things from the code, which can be crossed out but not written on. */
  locked?: string[]
  /** What taking something away is called: off a sketch, or crossed out. */
  removeName?: string
}

/** How long the board takes to glide through one click of a mouse wheel. */
const WHEEL_GLIDE_MS = 140

/** How long the board takes to bring an open card into view. */
const STEP_MS = 320
/** How long cards take to settle as a card opens or closes. */
const SETTLE_MS = 420

/** How much of the board's visible space a newly opened card takes. */
const ROOM_ACROSS = 0.7
const ROOM_DOWN = 0.78
/** A sketch is never fitted further out than this: its cards' words stay big
 *  enough to read, and any empty room runs on past the window. */
const SKETCH_LEAST_K = 0.85
/** The least room a card opened on the map gets, and the air it keeps
 *  around what is inside it, beyond the usual, for wires that loop round. */
const MAP_ROOM = { w: 480, h: 320 }
const MAP_AIR = 40

/** The air kept around what is fitted on screen, clear of the zoom bar along
 *  the foot and of the tool rail on the left. */
const FIT_PAD = { left: 24, right: 48, top: 48, bottom: 96 }
/** How far clear of a panel a picked card is brought, when the panel would
 *  hide it. */
const PICK_CLEAR = 16

/** Zoomed out past this, a card shows only its glyph and name and a wire only
 *  its verb, each drawn big enough to read: the rest is too small. On the map
 *  the card shrinks to its name. Nearer than this, the small words grow as
 *  the board shrinks, so a database fitted on screen still lists its fields. */
const NAMES_AT = { map: 0.6, sketch: 0.5 }
/** Further out still, a card is a block of its colour with its name across
 *  it, and an open card a tinted area with one big name. */
const BLOCKS_AT = 0.3

/** How the board is drawn at a zoom: everything, names only, or blocks. */
type Band = 'near' | 'names' | 'blocks'

/** How near the edge of what can be seen of the board a name tab is kept. */
const TAB_EDGE = 8
/** How tall an open card's name tab is, unscaled. */
const TAB_HIGH = 26

const GRIPS: Grip[] = ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se']

/** What a map hands the canvas so a person can shift its cards and its
 *  wires' sentences out of each other's way. The map is still only shown:
 *  where things sit is kept beside it, and moving one changes no code. */
export type Rearranging = {
  /** Where things have been put, by card id or by wire key, and how much
   *  room a card has when open, by `roomKey`. */
  spots: Arrangement
  /** Every card on the level where it now sits, with any sentence moved and
   *  any room changed, and the wires whose moved sentences a moved card has
   *  let go of. */
  onMove: (moves: Arrangement, letGo?: string[]) => void
  /** Forgets where these were put, so the map lays them out again. */
  onForget: (ids: string[]) => void
  /** A viewer's: things stay where they are put. */
  frozen?: boolean
}

/** What a map or a sketch hands the canvas so annotations can be drawn over
 *  it: its layers, and where changes to them go. A viewer sees them frozen. */
/** People and shallow software systems: no code says they are there, so a
 *  person adds, renames and takes them away on the map's project level. */
export type HandDrawn = {
  /** Adds one, hands back its id once it is on the map. `spots` says where
   *  the level's cards go now that it is there. */
  onAdd: (kind: 'person' | 'shallow software system', spots: (id: string) => Arrangement) => Promise<string>
  onRename: (id: string, name: string) => void
  onRemove: (ids: string[]) => void
}

export type Annotating = {
  layers: Layer[]
  onChange: (layers: Layer[], step?: string) => void
  frozen?: boolean
  /** Undo and redo for annotations where nothing else keeps a history: the map. */
  history?: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void }
}

/** Who else is on this board, and how this member's hands reach them. */
export type Together = {
  others: Other[]
  /** What others have hold of, and whose name to show. */
  heldBy: Map<string, string>
  onCursor: (inside: string, x: number, y: number) => void
  onDragging: (moves: { id: string; x: number; y: number }[]) => void
  /** Takes hold of things before moving or typing on them. False if someone
   *  else has one of them. */
  onHold: (ids: string[]) => Promise<boolean>
  onLetGo: (ids: string[]) => void
  /** Goes where a member is. */
  onGo: (inside: string) => void
  /** Tells this member's agent what they are looking at: the card they are
   *  inside, their pointer in its space, what is under it, what they have
   *  picked, and what the level shows. */
  onLooking?: (looking: { inside: string; x?: number; y?: number; over: string; picked: string[]; seen: Seen[] }) => void
}

/** Whether a wheel event comes from a trackpad rather than a mouse wheel.
 *  A wheel moves in whole notches, straight up and down; a trackpad sends
 *  small, uneven steps, often sideways too. A Mac speeds up a wheel spun fast,
 *  which makes its steps uneven as well, but it still counts whole notches of
 *  120, and a trackpad does not. Once a trackpad is heard, the rest of the
 *  same swipe counts as one, though its last steps may be big. */
const isTrackpad = (event: WheelEvent, until: { current: number }): boolean => {
  const now = performance.now()
  const step = event.deltaY || event.deltaX
  const { wheelDeltaX, wheelDeltaY } = event as WheelEvent & { wheelDeltaX: number; wheelDeltaY: number }
  const notched = (wheelDeltaX !== 0 || wheelDeltaY !== 0) && wheelDeltaX % 120 === 0 && wheelDeltaY % 120 === 0
  const pad =
    event.deltaMode === 0 &&
    ((event.deltaX !== 0 && event.deltaY !== 0) ||
      (event.deltaX !== 0 && !event.shiftKey) ||
      // A notch is whole, give or take the screen's scaling.
      (Math.abs(step - Math.round(step)) > 0.01 && !notched) ||
      Math.abs(step) < 40)
  if (pad || now < until.current) {
    until.current = now + 400
    return true
  }
  return false
}

/** A small thing this window remembers about how a person likes it, such as
 *  whether the card library is open. Never anything that matters. */
/** The grid's squares as the board is drawn now: as many 24px squares of the
 *  board as are 12 to 60px on screen, every fifth line stronger, lined up
 *  with the board wherever it has been moved. */
const gridOf = (view: View): CSSProperties => {
  let step = 24
  while (step * view.k < 12) step *= 5
  while (step * view.k > 60) step /= 5
  return { ['--grid-at' as string]: `${view.x}px ${view.y}px`, ['--grid-step' as string]: `${step * view.k}px` }
}

export const remembered = (key: string, otherwise: boolean): boolean => {
  try {
    const kept = window.localStorage.getItem(key)
    return kept === null ? otherwise : kept === 'yes'
  } catch {
    return otherwise
  }
}

export const remember = (key: string, value: boolean): void => {
  try {
    window.localStorage.setItem(key, value ? 'yes' : 'no')
  } catch {
    // Not remembered; it is only a preference.
  }
}

/** More wires than this into one card and their sentences collapse to the
 *  verb alone: a diagram cannot say eight things at once, so the card lists
 *  them instead. */
const BUSY = 4

/** How near, on the screen, an edge has to come to another to snap to it. */
const SNAP_PX = 6
/** The grid a card settles on when no edge is near. Half the dots' pitch. */
const GRID = 12

/** One thing being done with the pointer, from press to release. */
type Gesture =
  | { type: 'pan'; x: number; y: number; vx: number; vy: number; moved: boolean; button: number }
  | { type: 'zoombox'; from: Spot }
  /** A box drawn to pick with, and the level under where it was started. */
  | { type: 'pick'; from: Spot; base: string[]; annoBase: string[]; depth: number; moved: boolean }
  | {
      type: 'move'
      ids: string[]
      grab: Spot
      starts: Map<string, Box>
      moved: boolean
      sx: number
      sy: number
      copied?: boolean
      /** A wire's sentence, nudged aside: it settles where it is let go,
       *  with no grid and nothing to line up with. */
      free?: boolean
    }
  | { type: 'connect'; from: string; side: Side | null; rewire?: { id: string; end: 'from' | 'to' }; moved: boolean; sx: number; sy: number }
  /** Dragging one piece of a right-angle wire, square to the way it runs. */
  | { type: 'bend'; id: string; key: string; route: Spot[]; piece: number; across: boolean; shift: Spot; moved: boolean; sx: number; sy: number }
  /** Dragging a handle on an open card. */
  | { type: 'resize'; id: string; depth: number; grip: Grip; grab: Spot; start: Box; moved: boolean }

/** What a gesture under way is showing, before it lands. */
type Live = {
  marquee?: Box
  picked?: string[]
  moves?: Map<string, Spot>
  guides?: { x: number[]; y: number[] }
  line?: { from: Spot; to: Spot; target: string }
  /** The room of an open card whose handle is being dragged. */
  room?: { id: string; box: Box }
  /** A right-angle wire whose piece is being dragged, as it now runs. */
  bend?: { key: string; route: Spot[] }
  /** The card a card being dragged would go inside, let go now. */
  into?: string
}

/** The outline of a card that is not a plain box, if it is one. */
const outlineOf = (card: DrawnCard): string => {
  const shape = drawnShape(card)
  return shape ? CARD_SHAPES[shape].d : ''
}

/** A place on the border of an open card that a wire from outside meets, for
 *  the parts inside to wire to. */
type Hub = {
  id: string
  at: Spot
  /** The wire comes in here, rather than going out. */
  into: boolean
  kind: string
  /** The card at the other end of the wire. */
  name: string
  /** The level the open card sits on. */
  depth: number
  wire: string
}

/** Whether a card's icon, type and colour are a person's to change. A database,
 *  a store and a page are their own kinds, and a card on the context level is
 *  one of three. */
const restyles = (card: DrawnCard): boolean =>
  ownTypesAt(card.level) && card.kind !== 'database' && !isStore(card.kind) && (card.role ?? card.kind) !== 'page'

/** A database or a store holds stores, which are not a look a person makes up. */
const holdsStores = (card: { level: DrawnCard['level']; kind: string }): boolean =>
  isStore(card.kind) || (card.level === 'container' && (card.kind === 'database' || card.kind === 'files on disk'))

/** Whether anything can be drawn inside a card: anything but code, and a
 *  store, whose inner stores sit at its own level. */
const holdsCards = (card: { level: DrawnCard['level']; kind: string }): boolean =>
  levelInside[card.level] !== card.level || isStore(card.kind)

/** How wide the design of a store is, beside it on the board. */
const STORE_EDITOR_WIDTH = 300
/** How much of the board's height the design of a store wants, at most. */
const STORE_EDITOR_ROOM = 560

/** How wide a hub is on the board. */
const HUB_SIZE = 16

/** How wide an open card's name tab is, near enough, unscaled. Far out, the
 *  tab gives its type's word up to make room for the name. */
const lipWidth = (card: DrawnCard, band: Band = 'near'): number =>
  (band === 'blocks' ? 40 : 52 + kindWords(card).length * 7.5) + (card.name || 'Unnamed').length * 8.5

/** How much an open card's name tab is scaled, so its name stays readable
 *  however far out the board is, but never wider than the card. Far out it
 *  grows to the size of a name a person reads at a glance; zoomed in, it
 *  keeps its size on the screen rather than growing with the board. */
const lipScale = (card: DrawnCard, box: Box, k: number, band: Band): number => {
  const widest = Math.max(1, (box.w * 0.95) / lipWidth(card, band))
  return Math.min(Math.max(Math.min(1, 1 / k), (band === 'blocks' ? 1 : 0.8) / k), band === 'blocks' ? widest : Math.min(2.5, widest))
}

/** Near enough where an open card's name tab sits, above its top left
 *  corner, for wire sentences to keep off it. */
const lipBox = (card: DrawnCard, box: Box, scale = 1): Box => ({
  x: box.x,
  y: box.y - 30 * scale,
  w: lipWidth(card) * scale,
  h: 30 * scale,
})

/** How far a level is from the one in hand: how faded it is. */
const upClass = (up: number): string => (up > 0 ? ` map-up map-up--${Math.min(up, 3)}` : '')

/** Everything the library offers inside a card, in one list. */
const pickChoice = (card: Parameters<typeof choicesIn>[0], types: CardType[]): CardChoice[] =>
  choicesIn(card, types).flatMap((group) => group.choices)

export const MapCanvas = ({
  root,
  path,
  onPath,
  drawing,
  rearranging,
  annotating,
  agent,
  cardExtra,
  onStartSketch,
  together,
  cover,
  handDrawn,
}: {
  /** What the page puts on a card, if anything, by the card. */
  cardExtra?: (card: DrawnCard) => ReactNode
  root: DrawnCard
  path: string[]
  onPath: (path: string[]) => void
  drawing?: Drawing
  /** Left out, the map's cards and sentences stay where it lays them. */
  rearranging?: Rearranging
  /** Left out, no annotations are shown or drawn. */
  annotating?: Annotating
  /** Where an agent says it is working, to mark on the card or the card it
   *  is inside. */
  agent?: { card: string; words: string } | null
  onStartSketch?: () => void
  /** Others working here, if anyone. */
  together?: Together
  /** How much of the board a panel floating over it covers, in pixels, on
   *  either side. Fitting keeps clear of it, and what is picked, or what is
   *  inside the open card, is brought out from under it. */
  cover?: { right?: number; left?: number }
  /** Left out, the map's people and shallow software systems stay as they are. */
  handDrawn?: HandDrawn
}) => {
  const frame = useRef<HTMLDivElement>(null)
  const [view, showView] = useState<View>({ x: 0, y: 0, k: 1 })
  // A click of a mouse wheel glides to where it is going. Anything else that
  // moves the board takes over from the glide at once.
  const wheelGlide = useRef<{ to: View; frame: number } | null>(null)
  const setView = useCallback((next: SetStateAction<View>): void => {
    if (wheelGlide.current) cancelAnimationFrame(wheelGlide.current.frame)
    wheelGlide.current = null
    showView(next)
  }, [])
  useEffect(() => () => {
    if (wheelGlide.current) cancelAnimationFrame(wheelGlide.current.frame)
  }, [])
  const [moving, setMoving] = useState(false)
  const [tool, setTool] = useState<Tool>('pick')
  const [palette, setPaletteNow] = useState(() => remembered('codegraph-palette', true))
  const setPalette = (open: boolean | ((was: boolean) => boolean)): void =>
    setPaletteNow((was) => {
      const next = typeof open === 'function' ? open(was) : open
      remember('codegraph-palette', next)
      return next
    })
  // How this window draws wires, on every board: curved, or square.
  const [wireStyle, setWireStyleNow] = useState<WireStyle>(() => (remembered('codegraph-square-wires', false) ? 'square' : 'curved'))
  const setWireStyle = (style: WireStyle): void => {
    remember('codegraph-square-wires', style === 'square')
    setWireStyleNow(style)
  }
  const square = wireStyle === 'square'
  /** The shape a wire being drawn now takes: the board's, until Tab switches
   *  it, and then that, for the wires after it too. */
  const [drawAs, setDrawAs] = useState<WireStyle>(wireStyle)
  useEffect(() => setDrawAs(wireStyle), [wireStyle])
  /** How one wire is drawn: as a person chose for it, or as the board draws. */
  const wireShapeOf = (wire: { shape?: WireStyle }): WireStyle => wire.shape ?? wireStyle
  /** Something from the library waiting to be placed with a click, by its key. */
  const [armed, setArmed] = useState('')
  // Annotations: the library and the layers list, a shape waiting to be put
  // down, what is picked and what is being typed into, and which layer new
  // ones go on.
  const [annoOpen, setAnnoOpen] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)
  const [annoArmed, setAnnoArmed] = useState('')
  // The cards and the annotations share one side panel: opening one shuts the other.
  const openPalette = (open: boolean): void => {
    setPalette(open)
    if (open) {
      setAnnoOpen(false)
      setAnnoArmed('')
    }
  }
  const openAnnotations = (open: boolean): void => {
    setAnnoOpen(open)
    setAnnoArmed('')
    if (open) setPalette(false)
  }
  const [annoPicked, setAnnoPicked] = useState<string[]>([])
  const [annoEditing, setAnnoEditing] = useState('')
  const [activeLayer, setActiveLayer] = useState('')
  const [annoFresh, setAnnoFresh] = useState('')
  /** Where an annotation being dragged or sized has got to. */
  const [annoPreview, setAnnoPreview] = useState<Map<string, Box> | null>(null)
  const [keysOpen, setKeysOpen] = useState(false)
  /** Says which layer a key just stepped to, for a moment. */
  const [layerSaid, setLayerSaid] = useState('')

  /** The layer new annotations go on: the one picked, else the top one. */
  const layerFor = (layers: Layer[]): [Layer[], string] => {
    if (layers.some((l) => l.id === activeLayer)) return [layers, activeLayer]
    if (layers.length) return [layers, layers[layers.length - 1]!.id]
    return addLayer([], 'Annotations')
  }

  /** The layers to put a new annotation into, and which: worked out once a
   *  render, since a first layer made twice would be two different layers. */
  const ready = useMemo(() => (annotating ? layerFor(annotating.layers) : ([[], ''] as [Layer[], string])), [annotating?.layers, activeLayer])

  /** A kind picked up from the library, following the pointer. */
  const [lifting, setLifting] = useState<{ kind: string; x: number; y: number; moved: boolean } | null>(null)
  const [shutOverview, setShutOverview] = useState(true)
  const [hover, setHover] = useState('')
  /** The dot under the pointer where a wire from outside crosses into the open card. */
  const [portHover, setPortHover] = useState('')
  /** What is picked on a map that is only shown. A sketch keeps its own. */
  const [pickedOnMap, setPickedOnMap] = useState<string[]>([])
  const [live, setLive] = useState<Live>({})
  /** Words being written in place: a card's name, a wire's, or a note's. */
  const [editing, setEditing] = useState<{
    id: string
    text: string
    was: string
    /** When writing started: a blur in the first moments is a stray focus
     *  change from the press that opened it, not the person leaving. */
    since?: number
    first?: boolean
    /** A card's second line, what it is for, rather than its name. */
    says?: boolean
    /** A card's type, rather than its name. */
    type?: boolean
  } | null>(null)
  /** The card whose icon is being picked. */
  const [iconsFor, setIconsFor] = useState('')
  /** The store, or database, whose design is open beside it. */
  const [storeFor, setStoreFor] = useState('')
  /** The menu a right-click opened, and what it was over. */
  const [menu, setMenu] = useState<{ screen: Spot; inside: Spot; ids: string[] } | null>(null)
  /** Asking what to put where a wire was dropped, or the board double-clicked. */
  const [quick, setQuick] = useState<{ screen: Spot; inside: Spot; from: string } | null>(null)
  const [sizes, setSizes] = useState<Record<string, { w: number; h: number }>>({})
  const chips = useRef(new Map<string, HTMLDivElement>())
  const space = useRef(false)
  const gesture = useRef<Gesture | null>(null)
  /** A pointer pressed on a card or a dot, held only once it starts to drag,
   *  so a plain click or double-click still lands on what was pressed. */
  const pending = useRef<number | null>(null)
  /** Where the pointer last was during a gesture, for the board to keep
   *  moving under it at an edge. */
  const lastPointer = useRef<{ clientX: number; clientY: number } | null>(null)
  const dragged = useRef(false)
  const seen = useRef(view)
  seen.current = view
  const coverLeft = cover?.left ?? 0
  const coverRight = cover?.right ?? 0
  const coverNow = useRef({ left: coverLeft, right: coverRight })
  coverNow.current = { left: coverLeft, right: coverRight }
  /** How the board is drawn at this zoom, and the zoom in steps, for working
   *  out how tall a card is that hugs its name. */
  const band: Band = view.k < BLOCKS_AT ? 'blocks' : view.k < (drawing ? NAMES_AT.sketch : NAMES_AT.map) ? 'names' : 'near'
  const stepK = Math.max(BLOCKS_AT, Math.floor(view.k * 20) / 20)
  /** On the map, zoomed out to names, a card shrinks to its glyph and name. */
  const hugK = band === 'names' && !drawing ? stepK : 0

  /** Moves the board to a view in a straight line, a little at a time. A new
   *  aim while one is under way sets off from wherever the board has got to. */
  const glideTo = useCallback(
    (to: View): void => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setView(to)
        return
      }
      const from = seen.current
      const start = performance.now()
      if (wheelGlide.current) cancelAnimationFrame(wheelGlide.current.frame)
      const step = (now: number): void => {
        const t = Math.min(Math.max((now - start) / WHEEL_GLIDE_MS, 0), 1)
        if (t >= 1) {
          wheelGlide.current = null
          showView(to)
          return
        }
        wheelGlide.current = { to, frame: requestAnimationFrame(step) }
        showView({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, k: from.k + (to.k - from.k) * t })
      }
      wheelGlide.current = { to, frame: requestAnimationFrame(step) }
    },
    [setView],
  )

  const pickedIds = drawing?.pickedIds ?? pickedOnMap
  /** Picking something, on a sketch or on a map. */
  const setPickedIds = useCallback(
    (ids: string[]): void => {
      if (drawing) drawing.onPick(ids)
      else setPickedOnMap(ids)
    },
    [drawing],
  )
  /** Things can be moved about on a sketch, and on a map that says so. */
  const canMove = Boolean(drawing) || Boolean(rearranging && !rearranging.frozen)
  const trail = useMemo(() => walk(root, path), [root, path])
  /** The level in hand: the innermost card open. Everything drawn or moved
   *  goes there, and nothing outside it can be touched until a person has
   *  backed out to it (ADR 0012). */
  const workAt = trail.length - 1
  const focus = trail[workAt]!
  const typesHere = drawing?.cardTypes
  /** What the library and the quick menu offer on this level. */
  const choices = useMemo(
    () => (drawing ? pickChoice(focus, typesHere ?? []) : []),
    [Boolean(drawing), focus.level, focus.kind, typesHere],
  )

  // Where a person has moved a map's cards and sentences. It is laid over the
  // map rather than written into it, so re-reading the code leaves it alone.
  const spotsAt = useMemo(() => new Map((rearranging?.spots ?? []).map((spot) => [spot.id, spot])), [rearranging?.spots])
  // What others are dragging shows where their hand has it, before it lands.
  const theirDrags = useMemo(() => new Map((together?.others ?? []).flatMap((o) => o.dragging).map((d) => [d.id, d])), [together?.others])
  const asPut = useCallback(
    (card: DrawnCard): { children: DrawnCard[]; wires: DrawnWire[] } => {
      if (spotsAt.size === 0 && theirDrags.size === 0) return { children: card.children, wires: card.wires }
      return {
        children: card.children.map((child) => {
          const spot = theirDrags.get(child.id) ?? spotsAt.get(child.id)
          return spot ? { ...child, x: spot.x, y: spot.y } : child
        }),
        wires: card.wires.map((wire) => {
          const spot = spotsAt.get(keyOf(wire))
          return spot ? { ...wire, x: spot.x, y: spot.y } : wire
        }),
      }
    },
    [spotsAt, theirDrags],
  )

  /** The annotations on a level, for it to keep them clear of an open card. A
   *  line is only as much as its loose ends: an end holding something goes
   *  with whatever it holds. */
  const annosOf = useCallback(
    (level: string): AnnoThing[] =>
      (annotating?.layers ?? [])
        .filter((layer) => layer.shown)
        .flatMap((layer) => layer.items)
        .filter((a) => a.at === level)
        .flatMap((a): AnnoThing[] => {
          if (!a.from) return [{ id: a.id, box: { x: a.x, y: a.y, w: a.w, h: a.h }, near: a.near, around: Boolean(shapeOf(a.kind).behind) }]
          const ends: AnnoThing[] = []
          if ('x' in a.from) ends.push({ id: `${a.id}:from`, box: { x: a.from.x, y: a.from.y, w: 0, h: 0 } })
          if (a.to && 'x' in a.to) ends.push({ id: `${a.id}:to`, box: { x: a.to.x, y: a.to.y, w: 0, h: 0 } })
          return ends
        }),
    [annotating?.layers],
  )

  // What is on each level of the cards that are open, with anything being
  // dragged where the hand has it, so the card it is in can grow to hold it
  // and push its neighbours as it does.
  const contents = useMemo(
    () =>
      trail.map((card, depth) => {
        const put = asPut(card)
        const moves = depth === workAt ? live.moves : undefined
        // On the map a card is read, not drawn in, so it is only as tall as
        // what it says. On a sketch it keeps a little body to double-click into.
        const kids = drawing ? put.children : put.children.map((child) => ({ ...child, snug: true }))
        return {
          card,
          wires: put.wires,
          // Everything else holds still under the drag, even a card nobody
          // has put anywhere yet, which would otherwise be laid out afresh.
          children: moves
            ? layOut(kids, put.wires).map(({ card: child, box }) => {
                const to = moves.get(child.id)
                return { ...child, x: to?.x ?? box.x, y: to?.y ?? box.y }
              })
            : kids,
          notes: (card.notes ?? []).map((note) => {
            const to = moves?.get(note.id)
            return to ? { ...note, x: to.x, y: to.y } : note
          }),
          annos: annosOf(card.id),
        }
      }),
    [trail, workAt, asPut, live.moves, annosOf, drawing ? 1 : 0],
  )

  const anchors = useRef(new Map<string, Spot>())
  /** The room given to a card just opened, so it holds still until a person
   *  changes it. Never kept: opened on another screen, it fits that one. */
  const defaults = useRef(new Map<string, Box>())

  /** How much room a card has been given, if anyone has said. */
  const roomGiven = useCallback(
    (card: DrawnCard): Box | undefined => {
      const spot = spotsAt.get(roomKey(card.id))
      return spot && spot.w !== undefined && spot.h !== undefined ? { x: spot.x, y: spot.y, w: spot.w, h: spot.h } : card.room
    },
    [spotsAt],
  )

  /** Every open card, placed, each inside the one before. */
  const levels = useMemo(
    () =>
      openLevels({
        levels: contents,
        anchors: anchors.current,
        held: live.moves ? new Set(live.moves.keys()) : undefined,
        roomOf: (card, inside) => {
          if (live.room?.id === card.id) return live.room.box
          const given = roomGiven(card)
          if (given) return given
          const made = defaults.current.get(card.id)
          if (made) return made
          // On the map, nothing is drawn inside, so the room fits what is
          // there with air for wires that loop round, rather than a screen
          // around one small card. A sketch gets room to draw in.
          if (!drawing) {
            const room = roomAround(
              inside ? { x: inside.x - MAP_AIR, y: inside.y - MAP_AIR, w: inside.w + MAP_AIR * 2, h: inside.h + MAP_AIR * 2 } : null,
              { w: Math.max(sizeOf(card).w, MAP_ROOM.w), h: Math.max(sizeOf(card).h, MAP_ROOM.h) },
            )
            defaults.current.set(card.id, room)
            return room
          }
          const el = frame.current
          const k = seen.current.k
          const room = roomAround(inside, {
            w: Math.max(sizeOf(card).w, Math.round((el ? el.clientWidth : 1300) * ROOM_ACROSS / k)),
            h: Math.max(sizeOf(card).h, Math.round((el ? el.clientHeight : 800) * ROOM_DOWN / k)),
          })
          defaults.current.set(card.id, room)
          return room
        },
      }),
    [contents, live.moves, live.room, roomGiven, drawing ? 1 : 0],
  )

  // As a card opens or closes, everything on the board slides from where it
  // was to where it now belongs, and the wires go with it.
  const [settling, setSettling] = useState<{ from: Map<string, Box>; t: number } | null>(null)
  const shown = useMemo((): OpenLevel[] => {
    // Zoomed out to names on the map, a card is only as tall as its glyph and
    // name, about its own middle, and its wires meet it there.
    const hug = (p: Placed): Placed => {
      // A page keeps its picture, if it has a real one.
      if (!hugK || (isFrame(p.card) && (p.card.shot || p.card.mockup)) || drawnShape(p.card)) return p
      const h = headerHeight(p.card, p.box, hugK)
      return h >= p.box.h ? p : { card: p.card, box: { ...p.box, y: p.box.y + (p.box.h - h) / 2, h } }
    }
    const hugged = hugK ? levels.map((level) => ({ ...level, placed: level.placed.map(hug) })) : levels
    if (!settling) return hugged
    const by = springy(settling.t)
    const slide = (id: string, box: Box): Box => {
      const was = settling.from.get(id)
      return was ? between(was, box, by) : box
    }
    return hugged.map((level) => ({
      ...level,
      placed: level.placed.map((p) => ({ card: p.card, box: slide(p.card.id, p.box) })),
      noteBoxes: level.noteBoxes.map((n) => ({ note: n.note, box: slide(n.note.id, n.box) })),
      open: level.open ? { card: level.open.card, box: slide(level.open.card.id, level.open.box) } : null,
      annoBoxes: new Map([...level.annoBoxes].map(([id, box]) => [id, slide(id, box)])),
    }))
  }, [levels, settling, hugK])

  const working = shown[workAt]!
  const children = working.children
  /** The cards on this level a person drew here by hand, and so may rename
   *  and take away: people and shallow software systems, on the project level. */
  const drawnIds = useMemo(
    () =>
      new Set(
        handDrawn && !drawing && focus.level === 'project'
          ? children.filter((c) => c.kind === 'person' || c.kind === 'shallow software system').map((c) => c.id)
          : [],
      ),
    [handDrawn, drawing, focus.level, children],
  )
  /** A card just added, to start naming once it is drawn. */
  const [nameSoon, setNameSoon] = useState('')
  const wires = working.wires
  const notes: DrawnNote[] = working.notes
  const shift = working.shift
  const placed = working.placed
  const laid = placed
  const noteBoxes = working.noteBoxes
  /** Every card drawn as a card, innermost first, with the level it is on. */
  const everyCard = useMemo(
    () => shown.flatMap((level, depth) => level.placed.map((p) => ({ ...p, depth }))).reverse(),
    [shown],
  )
  /** What really reaches the open card from around it. The other cards around
   *  it are not drawn. */
  const reaching = useMemo(() => reachingOpen(shown), [shown])
  const unwired = reaching.notDrawn
  /** What is fading away or back for as long as the cards take to settle. */
  const [passing, setPassing] = useState<{ leaving: Set<string>; arriving: Set<string> } | null>(null)
  /** What is not on the board at all right now. */
  const notDrawn = useMemo(() => {
    if (!passing) return unwired
    return new Set([...unwired].filter((id) => !passing.leaving.has(id)))
  }, [unwired, passing])
  const passingOf = (id: string): 'leaving' | 'arriving' | undefined =>
    passing?.leaving.has(id) ? 'leaving' : passing?.arriving.has(id) ? 'arriving' : undefined
  const outside = useMemo(() => everyCard.filter((p) => p.depth !== workAt && !notDrawn.has(p.card.id)).reverse(), [everyCard, workAt, notDrawn])
  const everyNote = useMemo(() => shown.flatMap((level, depth) => level.noteBoxes.map((n) => ({ ...n, depth }))), [shown])

  // A sketch keeps every card where the canvas first showed it, so moving one
  // never shuffles the rest.
  useEffect(() => {
    if (!drawing) return
    if (children.some((c) => c.x === undefined || c.y === undefined))
      drawing.onPin(levels[workAt]!.natural.map((p) => ({ id: p.card.id, x: Math.round(p.box.x), y: Math.round(p.box.y) })))
  }, [drawing, children, levels, workAt])

  const where = useMemo(() => {
    const all = new Map<string, Box>(everyCard.map((p) => [p.card.id, p.box]))
    for (const level of shown) if (level.open) all.set(level.open.card.id, level.open.box)
    return all
  }, [everyCard, shown])

  const nameOf = useMemo(() => {
    const all = new Map<string, string>()
    for (const level of shown) for (const child of level.children) all.set(child.id, child.name || 'unnamed')
    return all
  }, [shown])

  const canDraw = Boolean(drawing)
  const cardBoxes = useMemo(() => [...where.values()], [where])
  const shapedAt = useMemo(() => {
    const all = new Map<string, string>()
    for (const p of everyCard) {
      const d = outlineOf(p.card)
      if (d) all.set(p.card.id, d)
    }
    return all
  }, [everyCard])

  /** What a wire's sentence keeps off besides the cards: the annotations
   *  drawn on every level, each by its outline; a frame only by its name, at
   *  its top left, since a sentence may sit anywhere inside it. Lines are left
   *  out: a sentence may sit on a line. */
  const annoKeeps = useMemo((): Keep[] => {
    if (!annotating) return []
    return shown.flatMap((level) => {
      const cards = [
        ...level.placed.map((p) => ({ id: p.card.id, box: p.box, d: outlineOf(p.card) })),
        ...(level.open ? [{ id: level.open.card.id, box: level.open.box, d: '' }] : []),
      ]
      return drawnAmong(annotating.layers, level.card.id, level.shift, cards, level.annoBoxes, notDrawn).flatMap((one): Keep[] => {
        if (one.ends) return []
        const shape = shapeOf(one.a.kind)
        // A frame drawn round things keeps sentences off its name and its
        // edges, but one may sit inside it.
        if (shape.behind) {
          const { x, y, w, h } = one.box
          return [
            { x, y, w: Math.min(w, 140), h: 26 },
            { x, y: y - 1, w, h: 2 },
            { x, y: y + h - 1, w, h: 2 },
            { x: x - 1, y, w: 2, h },
            { x: x + w - 1, y, w: 2, h },
          ]
        }
        return [{ ...one.box, ...(shape.d ? { d: shape.d } : {}) }]
      })
    })
  }, [annotating?.layers, shown, notDrawn])

  /** Every wire on screen, with its curve, its sentence, and where that sits,
   *  and the hubs where those wires meet the border of an open card. A level's
   *  hubs are worked out before the level inside it, whose wires end there. */
  const shapes = useMemo(() => {
    const boxes = new Map(where)
    const names = new Map(nameOf)
    const hubs: Hub[] = []
    const draw = (level: OpenLevel, depth: number) => {
      const ins = new Map<string, string[]>()
      for (const wire of level.wires) ins.set(wire.to, [...(ins.get(wire.to) ?? []), wire.from])
      // The wires arriving on one side of a card meet it at one place and
      // join (ADR 0034); each leaving one has a place of its own. Around the
      // open card each arriving one has its own too, for its hub.
      const slotted = endSlots(level.wires, boxes, keyOf, new Set(level.open ? [level.open.card.id] : []))
      const slotsOf = (wire: DrawnWire): Slots => slotted.get(wire) ?? { from: 0.5, to: 0.5 }
      const fitTo = (id: string, box: Box): ((at: Spot) => Spot) | undefined => {
        const d = shapedAt.get(id)
        return d ? (at) => meetOutline(d, box, at) : undefined
      }
      const loops = loopSides(level.wires, boxes, cardBoxes)
      /** A right-angle wire's shape: the way it turns, as it is being dragged
       *  or as it was left, from card to card. */
      const squared = (wire: DrawnWire, key: string, from: Box, to: Box): WireShape & { route: Spot[] } => {
        const outlineAt = (id: string, box: Box): { d: string; box: Box } | undefined => {
          const d = shapedAt.get(id)
          return d ? { d, box } : undefined
        }
        const route =
          live.bend?.key === key
            ? live.bend.route
            : toOutlines(squareRoute({
                from,
                to,
                sides: wire.sides,
                along: wire.along,
                slots: slotsOf(wire),
                bends: wire.bends?.map((p) => ({ x: p.x + level.shift.x, y: p.y + level.shift.y })),
              }), { from: outlineAt(wire.from, from), to: outlineAt(wire.to, to) })
        return { d: pathOf(route), at: pointAlong(route, 0.5), tail: route[0]!, head: route.at(-1)!, c1: route[1] ?? route[0]!, c2: route.at(-2) ?? route[0]!, route }
      }
      const rows = level.wires.flatMap((wire) => {
        const from = boxes.get(wire.from)
        const to = boxes.get(wire.to)
        if (!from || !to) return []
        // Around an open card, only the wires that reach it are drawn.
        if (level.open && !reaching.wires.has(wire)) {
          const wasShowing = passing && (notDrawn.has(wire.from) || notDrawn.has(wire.to) || passing.leaving.has(wire.from) || passing.leaving.has(wire.to))
          if (!wasShowing) return []
        }
        if (notDrawn.has(wire.from) || notDrawn.has(wire.to)) return []
        const key = keyOf(wire)
        return [
          {
            wire,
            key,
            depth,
            shape: ((wire.shape ?? wireStyle) === 'square'
              ? squared(wire, key, from, to)
              : wirePath(from, to, slotsOf(wire), cardBoxes, { from: fitTo(wire.from, from), to: fitTo(wire.to, to) }, loops.get(wire), wire.sides, wire.along)) as WireShape & { route?: Spot[] },
            // Further out than the level in hand, the verb alone, so the faded
            // levels around do not crowd the edges with words; and the same
            // when the board is zoomed out to names.
            small: (ins.get(wire.to) ?? []).length > BUSY || depth !== workAt || band !== 'near',
            said: sentenceOf(names.get(wire.from) ?? '', wire.kind, names.get(wire.to) ?? '', wire.words),
          },
        ]
      })
      const open = level.open?.card.id
      if (open && canDraw)
        for (const { wire, shape, key } of rows) {
          if (!wire.id || (wire.to !== open && wire.from !== open)) continue
          const into = wire.to === open
          const at = into ? shape.head : shape.tail
          const id = hubOfWire(wire.id)
          const name = names.get(into ? wire.from : wire.to) ?? ''
          boxes.set(id, { x: at.x - HUB_SIZE / 2, y: at.y - HUB_SIZE / 2, w: HUB_SIZE, h: HUB_SIZE })
          names.set(id, name)
          hubs.push({ id, at, into, kind: wire.kind, name, depth, wire: key })
        }
      return rows
    }
    const all = shown.flatMap(draw)
    // The dots where right-angle wires into one card join, level by level.
    const joins = shown.flatMap((_, depth) =>
      joinsOf(all.flatMap((one) => (one.depth === depth && one.shape.route ? [one.shape.route] : []))).map((at) => ({ at, depth })),
    )
    // What every sentence keeps off besides the cards: the name tab on each
    // open card, and the dots where wires cross into one.
    const tabs = shown.flatMap((level) => (level.open ? [lipBox(level.open.card, level.open.box, lipScale(level.open.card, level.open.box, stepK, band))] : []))
    const crossings = all.flatMap((one) => {
      const open = shown[one.depth]!.open?.card.id
      if (!open || (one.wire.to !== open && one.wire.from !== open)) return []
      const at = one.wire.to === open ? one.shape.head : one.shape.tail
      return [{ x: at.x - 8, y: at.y - 8, w: 16, h: 16 }]
    })
    // Where nowhere is clear at its own width, a sentence may wrap narrower:
    // between two cards side by side, to the gap less a little air; else to
    // a narrow column.
    const narrowOf = all.map((one) => {
      const a = boxes.get(one.wire.from)
      const b = boxes.get(one.wire.to)
      if (one.small || !a || !b) return 0
      const gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w))
      const beside = gap > 0 && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y)
      return beside ? Math.min(200, gap - 16) : 112
    })
    // Each sentence keeps clear of every card and of every other sentence,
    // at the size it was really drawn. Inside an open card it stays inside;
    // around one, it keeps off it.
    const chipsNow = all.map((one, i) => {
        const size = sizes[one.key]
        const w = size?.w ?? (one.small ? 60 : sentenceWidth(one.wire))
        const narrowW = narrowOf[i]!
        const wrapped = sizes[`${one.key}|narrow`]
        const narrow =
          narrowW >= 72 && narrowW < w - 8
            ? wrapped && wrapped.w <= narrowW + 1
              ? wrapped
              : { w: narrowW, h: Math.ceil(w / (narrowW - 16)) * 15 + 8 }
            : undefined
        const level = shown[one.depth]!
        // A sentence under the hand goes where the hand has it. One a person
        // has moved stays put, unless a card it joins is moving, in the hand
        // or pushed by a card opening, when it goes with its wire.
        const moving = one.depth === workAt ? live.moves : undefined
        const held = moving?.get(one.key)
        const put =
          one.wire.x !== undefined &&
          one.wire.y !== undefined &&
          !level.pushed.has(one.wire.from) &&
          !level.pushed.has(one.wire.to) &&
          !moving?.has(one.wire.from) &&
          !moving?.has(one.wire.to)
        const route = one.shape.route
        // On a right-angle wire, a sentence that was put somewhere sits on
        // the wire nearest there: its pieces are what a person bends.
        const putAt = put ? { x: one.wire.x! + level.shift.x, y: one.wire.y! + level.shift.y } : null
        return {
          at: held
            ? { x: held.x + level.shift.x, y: held.y + level.shift.y }
            : putAt
              ? route
                ? nearestOn(route, putAt)
                : putAt
              : one.shape.at,
          w,
          h: size?.h ?? 24,
          ...(narrow ? { narrow } : {}),
          tail: one.shape.tail,
          c1: one.shape.c1,
          c2: one.shape.c2,
          head: one.shape.head,
          fixed: Boolean(held) || put,
          ...(route ? { on: (t: number) => pointAlong(route, t) } : {}),
          within: one.depth > 0 ? shown[one.depth - 1]!.open?.box : undefined,
          avoid: [...tabs, ...crossings, ...(level.open ? [level.open.box] : [])],
        }
      })
    const spots = spread(chipsNow, [
      ...everyCard.filter((p) => !notDrawn.has(p.card.id)).map((p): Keep => {
        const d = shapedAt.get(p.card.id)
        return d ? { ...p.box, d } : p.box
      }),
      ...everyNote.map((n) => n.box),
      ...annoKeeps,
    ])
    // Only a sentence a person has moved bends its wire; the rest sit on it.
    const at = all.map((one, i) => ({
      ...one,
      at: spots[i]!,
      widest: spots[i]!.narrow ? narrowOf[i]! : undefined,
      shape: { ...one.shape, d: chipsNow[i]!.fixed && !one.shape.route ? wireThrough(one.shape, spots[i]!) : one.shape.d },
    }))
    return { all: at, outer: at.filter((one) => one.depth !== workAt), inner: at.filter((one) => one.depth === workAt), hubs, boxes, joins }
  }, [shown, where, cardBoxes, shapedAt, canDraw, nameOf, sizes, everyCard, everyNote, workAt, live.moves, live.bend, notDrawn, passing, reaching, wireStyle, band, stepK, annoKeeps])

  /** The hubs on the border of the card open now: the only ones in reach. */
  const hubsHere = useMemo(() => shapes.hubs.filter((hub) => hub.depth + 1 === workAt), [shapes.hubs, workAt])

  // Sentences are measured as drawn, so the next layout keeps each one clear
  // of the cards at its true size rather than a guess at it.
  useLayoutEffect(() => {
    let changed = false
    const next: Record<string, { w: number; h: number }> = {}
    for (const [drawn, element] of chips.current) {
      // A wrapped one is measured apart from how it is unwrapped.
      const key = element.dataset.narrow ? `${drawn}|narrow` : drawn
      const w = element.offsetWidth
      const h = element.offsetHeight
      next[key] = { w, h }
      const was = sizes[key]
      if (!was || Math.abs(was.w - w) > 1 || Math.abs(was.h - h) > 1) changed = true
    }
    // Keep how each was last measured the other way, wrapped or not.
    for (const [key, size] of Object.entries(sizes)) if (!(key in next)) next[key] = size
    if (changed) setSizes(next)
  })

  /** Where a wire from outside crosses the border of a card that is open,
   *  and the card inside it the wire really reaches, to carry it through to. */
  const ports = useMemo(
    () =>
      shown.flatMap((level, depth) => {
        const open = level.open
        const within = shown[depth + 1]
        if (!open || !within) return []
        // Every card drawn inside the open one, and everything inside those,
        // by the card on that level that holds it.
        const holder = new Map<string, string>()
        const hold = (card: DrawnCard, top: string): void => {
          holder.set(card.id, top)
          for (const child of card.children) hold(child, top)
        }
        for (const child of within.children) hold(child, child.id)
        const id = open.card.id
        return shapes.all
          .filter((one) => one.depth === depth && (one.wire.to === id || one.wire.from === id))
          .map((one) => {
            const into = one.wire.to === id
            const meets = into ? one.shape.head : one.shape.tail
            // Further out than the level around the open card, a wire is only
            // carried on through the card it comes on through.
            const onward = depth + 1 < workAt ? within.open?.card.id : undefined
            const reached = [
              ...new Set((one.wire.ends ?? []).map((end) => holder.get(into ? end.to : end.from)).filter((held): held is string => Boolean(held) && (!onward || held === onward))),
            ]
            const through = reached.flatMap((held) => {
              const box = where.get(held)
              if (!box) return []
              const to = sideOf(box, facing(box, meets))
              return [{ id: held, d: into ? curve(meets, to) : curve(to, meets), into }]
            })
            return { open: id, key: one.key, verb: one.wire.kind, x: meets.x, y: meets.y, through }
          })
          .filter((port) => port.x >= open.box.x - 2 && port.x <= open.box.x + open.box.w + 2)
      }),
    [shapes, shown, where],
  )

  /** What reaches a busy card, listed beside it, because a wall of chips
   *  says nothing and a list says everything. */
  const pins = useMemo(() => {
    const id = pickedIds.length === 1 ? pickedIds[0]! : hover
    if (!id) return null
    const rows = wires.filter((wire) => wire.to === id)
    if (rows.length <= BUSY) return null
    const at = where.get(id)
    const card = children.find((c) => c.id === id)
    if (!at || !card) return null
    return { at, name: card.name, rows: rows.slice(0, 6), more: rows.length - 6 }
  }, [pickedIds, hover, children, wires, where])

  /** How a wire is picked: on a sketch by its own id, and on the map, where
   *  the code gives wires none, by the key it is drawn under. */
  const onSketch = Boolean(drawing)
  const wireRef = useCallback(
    (one: { wire: { id?: string }; key: string }): string => (onSketch ? (one.wire.id ?? '') : (one.wire.id ?? one.key)),
    [onSketch],
  )

  /** What is in focus: the cards and wires picked, which hold the focus until
   *  they are let go, or else the card under the pointer (ADR 0031). */
  const inFocus = useMemo(() => {
    const picked = pickedIds.filter((id) => children.some((c) => c.id === id) || shapes.all.some((one) => wireRef(one) === id))
    return picked.length ? picked : hover ? [hover] : []
  }, [pickedIds, hover, children, shapes, wireRef])

  /** The wires of the cards in focus, which light up so a person can see at
   *  a glance what reaches them and what they reach, and the cards at their
   *  other ends. A wire to a hub carries on along the hub's own wire. A wire
   *  picked by itself lights with the cards at its ends. */
  const { lit, linked, litHubs, focused } = useMemo(() => {
    const keys = new Set<string>()
    const cards = new Set<string>()
    const hubIds = new Set<string>()
    const focused = new Set<string>()
    if (!inFocus.length || live.moves) return { lit: keys, linked: cards, litHubs: hubIds, focused }
    const follow = (one: (typeof shapes.all)[number]): void => {
      keys.add(one.key)
      for (const end of [one.wire.from, one.wire.to]) {
        if (!endsAtHub(end)) {
          cards.add(end)
          continue
        }
        hubIds.add(end)
        const hub = shapes.hubs.find((h) => h.id === end)
        const outer = hub && shapes.all.find((other) => other.key === hub.wire)
        if (outer && !keys.has(outer.key)) follow(outer)
      }
    }
    for (const id of inFocus) {
      const wire = shapes.all.find((one) => wireRef(one) === id)
      if (wire) {
        follow(wire)
        continue
      }
      cards.add(id)
      focused.add(id)
      for (const one of shapes.all) if (one.wire.from === id || one.wire.to === id) follow(one)
    }
    return { lit: keys, linked: cards, litHubs: hubIds, focused }
  }, [inFocus, shapes, live.moves, wireRef])

  const fitted = useCallback((): View => {
    const el = frame.current
    // Fitting with a card open takes in the cards wired to it as well, because
    // keeping how the outside world reaches it is the point of opening it in
    // place rather than replacing the screen.
    const at = levels.length - 2
    const level = at >= 0 ? levels[at]! : null
    const open = level?.open ?? null
    const bounds = level && open
      ? boundsOf([
          // with its name tab above it
          { ...open.box, y: open.box.y - 28, h: open.box.h + 28 },
          ...level.placed
            .filter((p) => level.wires.some((wire) => (wire.from === open.card.id && wire.to === p.card.id) || (wire.to === open.card.id && wire.from === p.card.id)))
            .map((p) => p.box),
        ])
      : boundsOf([
          ...levels[0]!.placed.map((p) => p.box),
          ...levels[0]!.noteBoxes.map((n) => n.box),
          // and what is drawn over it, a sticky note above the cards as much as the cards
          ...[...levels[0]!.annoBoxes.values()].filter((box) => box.w > 0 && box.h > 0),
        ])
    if (!el || bounds.w === 0) return { x: (el?.clientWidth ?? 0) / 2, y: (el?.clientHeight ?? 0) / 2, k: 1 }
    // Fitted into what the floating controls, and any panel over the board,
    // leave clear.
    const left = FIT_PAD.left + coverNow.current.left
    const across = el.clientWidth - left - FIT_PAD.right - coverNow.current.right
    const down = el.clientHeight - FIT_PAD.top - FIT_PAD.bottom
    const k = Math.max(0.05, Math.min(across / bounds.w, down / bounds.h, 1.3))
    // A sketch's words stay readable: rather than fit far out, it fits what
    // is drawn on the level in hand and lets the empty room run past the edge.
    const drawn = levels.at(-1)!
    const inner = [...drawn.placed.map((p) => p.box), ...drawn.noteBoxes.map((n) => n.box)]
    if (drawing && k < SKETCH_LEAST_K && inner.length) {
      const what = boundsOf(inner)
      const near = Math.max(k, Math.min(SKETCH_LEAST_K, across / what.w, down / what.h))
      return {
        x: left + across / 2 - (what.x + what.w / 2) * near,
        y: FIT_PAD.top + down / 2 - (what.y + what.h / 2) * near,
        k: near,
      }
    }
    return {
      x: left + across / 2 - (bounds.x + bounds.w / 2) * k,
      y: FIT_PAD.top + down / 2 - (bounds.y + bounds.h / 2) * k,
      k,
    }
  }, [levels, drawing ? 1 : 0])
  const fittedNow = useRef(fitted)
  fittedNow.current = fitted

  const fit = useCallback((): void => setView(fittedNow.current()), [])

  /** Glides the board somewhere rather than jumping. */
  const glide = useCallback((to: View): void => {
    setMoving(true)
    setView(to)
    setTimeout(() => setMoving(false), STEP_MS)
  }, [])

  // A panel coming out over the board brings what it is about out from under
  // it. One that came out for a pick moves the board only if it hides part
  // of what was picked, and only as far as brings it out; one that came out
  // on its own, like a proposal's list, slides the level clear, or fits it
  // into what is left where a slide is not enough.
  const coverKey = `${coverLeft},${coverRight}`
  const coverWas = useRef(coverKey)
  /** How far the board was slid to clear a panel, so it slides back the same
   *  way once the panel goes. */
  const slidFor = useRef(0)
  const clearOfCover = useCallback((ownOnly = false): void => {
    const el = frame.current
    if (!el) return
    if (!coverNow.current.left && !coverNow.current.right) {
      const back = slidFor.current
      slidFor.current = 0
      // A moment later, once whatever closed the panel (a card taken off,
      // say) has settled on the board.
      // If the person moves the board in that moment, it stays where they put it.
      const from = seen.current
      if (back)
        setTimeout(() => {
          const now = seen.current
          if (now.x === from.x && now.y === from.y && now.k === from.k) glide({ ...now, x: now.x - back })
        }, STEP_MS)
      return
    }
    const v = seen.current
    const slide = (dx: number): void => {
      if (!dx) return
      slidFor.current += dx
      glide({ ...v, x: v.x + dx })
    }
    const clear = {
      x: coverNow.current.left + FIT_PAD.left,
      y: FIT_PAD.top,
      w: el.clientWidth - coverNow.current.left - coverNow.current.right - FIT_PAD.left * 2,
      h: el.clientHeight - FIT_PAD.top - FIT_PAD.bottom,
    }
    if (clear.w <= 0 || clear.h <= 0) return
    if (ownOnly) {
      const own = pickedIds.flatMap((id) => {
        const box = where.get(id)
        return box ? [box] : []
      })
      // A picked wire's panel already keeps to the side away from it.
      if (!own.length) return
      const target = boundsOf(own)
      const left = v.x + target.x * v.k
      const right = left + target.w * v.k
      const edge = el.clientWidth - coverNow.current.right - PICK_CLEAR
      // Its left edge first, where it is wider than what the panel leaves.
      if (right > edge) slide(Math.max(edge - right, clear.x - left))
      return
    }
    const level = [...placed.map((p) => p.box), ...noteBoxes.map((n) => n.box)]
    if (!level.length) return
    const whole = boundsOf(level)
    if (whole.w * v.k <= clear.w) {
      const left = v.x + whole.x * v.k
      const right = left + whole.w * v.k
      let dx = 0
      if (right > clear.x + clear.w) dx = clear.x + clear.w - right
      if (left + dx < clear.x) dx = clear.x - left
      slide(dx)
      return
    }
    const k = Math.min(v.k, clear.w / whole.w, clear.h / whole.h)
    slidFor.current = 0
    glide({ k, x: clear.x + clear.w / 2 - (whole.x + whole.w / 2) * k, y: clear.y + clear.h / 2 - (whole.y + whole.h / 2) * k })
  }, [pickedIds, where, placed, noteBoxes, glide])
  const clearOfCoverNow = useRef(clearOfCover)
  clearOfCoverNow.current = clearOfCover
  /** The board never slides under a hand that is still pressing: a slide asked
   *  for then waits until the pointer is let go. */
  const clearWaits = useRef<'all' | 'own' | ''>('')
  const clearSoon = (ownOnly = false): void => {
    if (gesture.current || pending.current !== null) clearWaits.current = clearWaits.current === 'all' || !ownOnly ? 'all' : 'own'
    else clearOfCoverNow.current(ownOnly)
  }
  useEffect(() => {
    if (coverWas.current === coverKey) return
    coverWas.current = coverKey
    // A panel that came out for a pick only clears the pick; one that came
    // out on its own clears the level.
    clearSoon(pickedIds.length > 0)
  }, [coverKey])
  // Picking something else while a panel is out brings it out from under the
  // panel, if it is there; the board stays put otherwise.
  const pickKey = pickedIds.join(',')
  const pickWas = useRef(pickKey)
  useEffect(() => {
    if (pickWas.current === pickKey) return
    pickWas.current = pickKey
    if (pickKey && (coverNow.current.left || coverNow.current.right)) clearSoon(true)
  }, [pickKey])

  // The board opens fitted to what is there. Drawing on a level leaves the
  // view where the person has it.
  useLayoutEffect(() => {
    setView(fittedNow.current())
  }, [drawing ? '' : root])

  // A card opening or closing changes nothing else on the screen: the cards
  // slide to their new places, and the board glides just enough to keep the
  // open card in view. It only ever zooms out, and only if the card would not
  // fit. Backing out puts the board back as it was.
  const pathKey = path.join('/')
  const drawnPath = useRef(path)
  const drawnAt = useRef(new Map<string, Box>())
  const drawnUnwired = useRef(new Set<string>())
  const viewsAt = useRef(new Map<string, View>())
  useLayoutEffect(() => {
    const was = drawnPath.current
    if (was.join('/') !== pathKey) {
      const el = frame.current
      const now = seen.current
      const closed = was.filter((id) => !path.includes(id))
      const opened = path.filter((id) => !was.includes(id))
      for (const id of opened) viewsAt.current.set(id, now)
      setSettling({ from: drawnAt.current, t: 0 })
      setPassing({
        leaving: new Set([...unwired].filter((id) => !drawnUnwired.current.has(id))),
        arriving: new Set([...drawnUnwired.current].filter((id) => !unwired.has(id))),
      })
      drawing?.onLevel(path[path.length - 1] ?? '')
      setPickedIds([])
      setAnnoPicked([])
      setAnnoEditing('')
      // What was under the pointer may have just opened, or can no longer be picked.
      setHover('')
      setEditing(null)
      setQuick(null)
      const around = levels.at(-2)
      const deepest = around?.open
      if (opened.length && around && deepest && el && !drawing) {
        // On the map the room fits what is inside, so the board fits the room
        // and the cards wired to it, nearer or further.
        glide(fittedNow.current())
      } else if (opened.length && around && deepest && el) {
        const pad = 36
        const lip = 40
        const k = Math.min(now.k, (el.clientWidth - pad * 2 - coverLeft - coverRight) / deepest.box.w, (el.clientHeight - pad * 2 - lip) / deepest.box.h)
        // In the middle, or as far towards the cards wired to it as it can go
        // with the whole card still on screen, so they stay in sight.
        const wired = around.placed.filter((p) =>
          around.wires.some((w) => (w.from === deepest.card.id && w.to === p.card.id) || (w.to === deepest.card.id && w.from === p.card.id)),
        )
        const middle = boundsOf([deepest.box, ...wired.map((p) => p.box)])
        // The name tab of the card it was opened in stays in sight too, where
        // there is room for it, so a person sees what they are inside.
        const parent = levels.at(-3)?.open
        const withTab = parent ? boundsOf([deepest.box, lipBox(parent.card, parent.box)]) : deepest.box
        const must =
          (withTab.w * k <= el.clientWidth - FIT_PAD.left - coverLeft - pad - coverRight && withTab.h * k <= el.clientHeight - pad - FIT_PAD.bottom)
            ? withTab
            : deepest.box
        // Kept clear of the zoom bar at the foot where there is room to.
        const onto = (size: number, at: number, length: number, centre: number, before: number, after: number): number =>
          Math.max(before - at * k, Math.min(size - after - (at + length) * k, size / 2 - centre * k))
        glide({
          k,
          x: onto(el.clientWidth, must.x, must.w, middle.x + middle.w / 2, FIT_PAD.left + coverLeft, pad + coverRight),
          y: onto(el.clientHeight, must.y, must.h, middle.y + middle.h / 2, must === deepest.box ? pad + lip : pad, FIT_PAD.bottom),
        })
      } else if (closed.length) {
        // Back to how the board was when that card was opened; or, for a card
        // that came open with the board (a sketch started inside it), fitted.
        const back = viewsAt.current.get(closed[0]!)
        glide(back ?? fittedNow.current())
      }
      for (const id of closed) {
        viewsAt.current.delete(id)
        defaults.current.delete(id)
      }
    }
    drawnPath.current = path
    drawnUnwired.current = unwired
    drawnAt.current = new Map([
      ...where,
      ...everyNote.map((n) => [n.note.id, n.box] as const),
      ...shown.flatMap((level) => [...level.annoBoxes]),
    ])
  })

  useEffect(() => {
    if (!settling) setPassing(null)
  }, [settling])

  useEffect(() => {
    if (!settling) return
    const from = settling.from
    const began = performance.now()
    let tick = 0
    const step = (): void => {
      const t = (performance.now() - began) / SETTLE_MS
      if (t >= 1) {
        setSettling(null)
        return
      }
      setSettling((was) => (was && was.from === from ? { from, t } : was))
      tick = requestAnimationFrame(step)
    }
    tick = requestAnimationFrame(step)
    // A hidden window gets no frames; it still has to finish.
    const stop = setTimeout(() => setSettling((was) => (was?.from === from ? null : was)), SETTLE_MS + 200)
    return () => {
      cancelAnimationFrame(tick)
      clearTimeout(stop)
    }
  }, [settling?.from])

  useEffect(() => {
    const refit = (): void => setView(fittedNow.current())
    window.addEventListener('resize', refit)
    return () => window.removeEventListener('resize', refit)
  }, [])

  // A person has nothing inside, so a person's card is never opened.
  const canOpen = (card: DrawnCard): boolean =>
    drawnShape(card) !== 'person' && (drawing ? card.level !== 'code' && card.level !== drawing.floor : card.children.length > 0)

  /** Opening a card: it grows where it is, and any card already open on its
   *  level, with whatever is open inside that, closes. */
  const openCard = useCallback(
    (card: DrawnCard, depth: number): void => {
      if (!canOpen(card)) return
      onPath(deeper([...trail.slice(0, depth + 1), card], Boolean(drawing)))
    },
    [trail, onPath, drawing],
  )

  /** Closes the card at a place in the trail, with anything open inside it. */
  const closeCard = useCallback(
    (depth: number): void => {
      if (depth < 1) return
      onPath(shallower(trail.slice(0, depth + 1), Boolean(drawing)))
    },
    [trail, onPath, drawing],
  )

  /** Backing out one level. */
  const backOut = useCallback((): void => closeCard(trail.length - 1), [closeCard, trail.length])

  /** Fills the screen with one card, without going into it: a way to read a
   *  crowded level one card at a time. */
  /** Fills the screen with one box on the board: a card, or an annotation. */
  const frameBox = useCallback((at: Box): void => {
    const el = frame.current
    if (!el || at.w <= 0 || at.h <= 0) return
    const k = Math.min(Math.min(el.clientWidth / at.w, el.clientHeight / at.h) * 0.9, 4)
    setMoving(true)
    setView({ k, x: el.clientWidth / 2 - (at.x + at.w / 2) * k, y: el.clientHeight / 2 - (at.y + at.h / 2) * k })
    setTimeout(() => setMoving(false), STEP_MS)
  }, [])

  const frameOn = useCallback((id: string): void => {
    const at = where.get(id)
    if (at) frameBox(at)
  }, [where, frameBox])

  /** Where the pointer is over the board now, for keys that act on what is under it. */
  const pointerNow = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const move = (event: globalThis.PointerEvent): void => {
      pointerNow.current = { x: event.clientX, y: event.clientY }
    }
    const leave = (): void => {
      pointerNow.current = null
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])

  /** The annotation right under the pointer, as a box on the board. */
  const annotationUnderPointer = (): Box | null => {
    const at = pointerNow.current
    const el = frame.current
    if (!at || !el) return null
    const hit = document
      .elementsFromPoint(at.x, at.y)
      .find((one) => one instanceof Element && one.closest('[data-anno]'))
      ?.closest('[data-anno]')
    if (!hit) return null
    const box = hit.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    return {
      x: (box.left - rect.left - view.x) / view.k,
      y: (box.top - rect.top - view.y) / view.k,
      w: box.width / view.k,
      h: box.height / view.k,
    }
  }

  const zoomBy = useCallback((by: number): void => {
    const el = frame.current
    if (!el) return
    setView((v) => {
      const k = Math.min(Math.max(v.k * by, 0.1), 4)
      const cx = el.clientWidth / 2
      const cy = el.clientHeight / 2
      return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k }
    })
  }, [])

  // A trackpad and a mouse wheel ask for different things. Two fingers on a
  // trackpad pan, and with Ctrl (or a pinch) zoom. A mouse wheel zooms; with
  // Ctrl it pans up and down, with Shift across. Zooming only ever zooms: it
  // never opens or closes a card.
  const padUntil = useRef(0)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const wheel = (event: WheelEvent): void => {
      event.preventDefault()
      const pad = isTrackpad(event, padUntil)
      const v = seen.current
      const held = event.ctrlKey || event.metaKey
      if (pad && !held) {
        setView({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY })
        return
      }
      if (!pad && held) {
        setView({ ...v, y: v.y - (event.deltaY || event.deltaX) })
        return
      }
      if (!pad && event.shiftKey) {
        setView({ ...v, x: v.x - (event.deltaX || event.deltaY) })
        return
      }
      const rect = el.getBoundingClientRect()
      const cx = event.clientX - rect.left
      const cy = event.clientY - rect.top
      // A wheel spun fast sends huge steps; each counts for one notch at most,
      // or one flick would throw the board from one end of the zoom to the other.
      const step = pad ? event.deltaY : Math.min(Math.max(event.deltaY, -120), 120)
      // A click adds to where the last one was going, not to where it has got.
      const base = pad ? v : (wheelGlide.current?.to ?? v)
      const k = Math.min(Math.max(base.k * Math.exp(-step * (pad ? 0.01 : 0.0015)), 0.08), 5)
      const worldX = (cx - base.x) / base.k
      const worldY = (cy - base.y) / base.k
      const to = { k, x: cx - worldX * k, y: cy - worldY * k }
      if (pad) setView(to)
      else glideTo(to)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [setView, glideTo])

  const startEditing = useCallback(
    (id: string, says = false): void => {
      // On a map, only the name of a card drawn there by hand can be written.
      if (drawing ? drawing.locked?.includes(id) : says || !drawnIds.has(id)) return
      const card = children.find((c) => c.id === id)
      const wire = wires.find((w) => w.id === id)
      const note = notes.find((n) => n.id === id)
      const was = card ? (says ? card.says : card.name) : wire ? wire.words : note ? note.text : null
      if (was === null) return
      setPickedIds([id])
      setEditing({ id, text: was, was, says: Boolean(card && says), since: Date.now() })
    },
    [drawing, focus, notes, drawnIds, setPickedIds],
  )

  // Something being written on is always in sight: a card made off the edge
  // of the board, or under the panel, brings the board round to it.
  useEffect(() => {
    if (!editing) return
    const box = where.get(editing.id) ?? noteBoxes.find((n) => n.note.id === editing.id)?.box
    const el = frame.current
    if (!box || !el) return
    const MARGIN = 48
    const v = seen.current
    const left = v.x + box.x * v.k
    const top = v.y + box.y * v.k
    const right = left + box.w * v.k
    const bottom = top + box.h * v.k
    let dx = 0
    let dy = 0
    const clearRight = el.clientWidth - MARGIN - coverRight
    const clearLeft = MARGIN + coverLeft
    if (right > clearRight) dx = clearRight - right
    if (left + dx < clearLeft) dx = clearLeft - left
    if (bottom > el.clientHeight - MARGIN) dy = el.clientHeight - MARGIN - bottom
    if (top + dy < MARGIN) dy = MARGIN - top
    if (dx || dy) setView((now) => ({ ...now, x: now.x + dx, y: now.y + dy }))
  }, [editing?.id, where, noteBoxes, coverLeft, coverRight])

  const finishEditing = useCallback(
    (keep: boolean): void => {
      if (!editing || (!drawing && !handDrawn)) return
      if (keep && editing.text !== editing.was) {
        if (!drawing) handDrawn!.onRename(editing.id, editing.text)
        else if (editing.type) {
          const card = children.find((c) => c.id === editing.id)
          if (card) drawing.onKind(editing.id, editing.text.trim() || 'card', lookOf(card) ?? BLANK_LOOK)
        } else drawing.onText(editing.id, editing.text, editing.first, editing.says ? 'says' : undefined)
      }
      setEditing(null)
    },
    [editing, drawing, children, handDrawn],
  )

  useEffect(() => {
    if (!nameSoon || !where.has(nameSoon)) return
    setNameSoon('')
    startEditing(nameSoon)
  }, [nameSoon, where, startEditing])

  /** Adds a person or a shallow software system where the board was
   *  right-clicked, keeping the rest of the level where it is drawn now, and
   *  opens its name for writing. */
  const addHere = async (kind: 'person' | 'shallow software system', at: Spot): Promise<void> => {
    if (!handDrawn) return
    const level = rearranging && !rearranging.frozen ? levelNow(new Map()) : []
    const id = await handDrawn.onAdd(kind, (made) => {
      if (!rearranging || rearranging.frozen) return []
      const { w, h } = sizeOf({ ...root, id: made, name: '', says: '', kind, level: 'system', children: [], wires: [] })
      return [...level, { id: made, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) }]
    })
    if (!id) return
    setPickedIds([id])
    setNameSoon(id)
  }

  /** Starts writing a card's type where it is shown. A blank card has none yet,
   *  so the box starts empty rather than saying "card". */
  const startTyping = (card: DrawnCard): void => {
    const was = card.kind === 'card' ? '' : card.kind
    setIconsFor('')
    setEditing({ id: card.id, text: was, was, type: true, since: Date.now() })
  }

  /** Writing starts once the press that made the thing has finished, or
   *  the press would take the typing away from it as it lands. */
  const writeSoon = (id: string): void => {
    setTimeout(() => setEditing({ id, text: '', was: '', first: true, since: Date.now() }), 0)
  }

  /** A card put down, and then straight into writing its name. It is made from
   *  whatever the library has under that key, or else as that kind. */
  const placeAt = useCallback(
    (at: Spot, key: string, from = '', look?: CardLook): void => {
      if (!drawing) return
      const choice = choices.find((one) => one.key === key)
      const hub = shapes.hubs.find((one) => one.id === from)
      const id = drawing.onPlace(at, choice?.kind ?? key, from, hub ? { into: hub.into, kind: hub.kind } : undefined, look ?? choice?.look, from && drawAs !== wireStyle ? drawAs : undefined)
      drawing.onPick([id])
      writeSoon(id)
    },
    [drawing, choices, shapes.hubs, drawAs, wireStyle],
  )

  /** A note is a sticky note: an annotation, put on the layer in use and
   *  opened for typing. Without annotations, the sketch's own note. */
  const noteAt = useCallback(
    (at: Spot): void => {
      if (annotating) {
        const [layers, layerId] = ready
        const [next, id] = placeAnnotation(layers, layerId, focus.id, 'sticky', { x: at.x + 90, y: at.y + 55 })
        annotating.onChange(next)
        drawing?.onPick([])
        setAnnoPicked([id])
        setAnnoFresh(id)
        setTimeout(() => setAnnoEditing(id), 0)
        return
      }
      if (!drawing) return
      const id = drawing.onNote(at)
      drawing.onPick([id])
      writeSoon(id)
    },
    [drawing, annotating, focus.id, ready],
  )

  /** One thing in hand at a time: picking a tool, a card or a shape puts down
   *  whichever was held. Pressing the key of the one held puts it down too. */
  const pickTool = (next: Tool): void => {
    setArmed('')
    setAnnoArmed('')
    setTool(next)
  }
  const armCard = (kind: string): void => {
    setAnnoArmed('')
    // The card library and the annotation library share a place; show the
    // one the key reached for.
    setAnnoOpen(false)
    if (drawing) setPalette(true)
    setTool('pick')
    setArmed((held) => (held === kind ? '' : kind))
  }
  const armShape = (kind: string): void => {
    if (annotating?.frozen) return
    setArmed('')
    setTool('pick')
    setAnnoArmed((held) => (held === kind ? '' : kind))
  }

  useEffect(() => {
    const typing = (target: EventTarget | null): boolean =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    const down = (event: KeyboardEvent): void => {
      if (event.key === ' ' && !typing(event.target)) {
        space.current = true
        return
      }
      if (typing(event.target)) return
      const plain = !event.ctrlKey && !event.metaKey && !event.altKey
      // Tab switches a wire between curved and right angles: the one being
      // drawn, and the ones after it; or else the one wire picked.
      if (event.key === 'Tab' && plain && !event.shiftKey && drawing) {
        const drawingOne = gesture.current?.type === 'connect' || tool === 'wire'
        const wire = !drawingOne && pickedIds.length === 1 ? shapes.inner.find((x) => x.wire.id === pickedIds[0])?.wire : undefined
        if (drawingOne) {
          event.preventDefault()
          setDrawAs((was) => (was === 'square' ? 'curved' : 'square'))
          return
        }
        if (wire?.id && drawing.onWireShape) {
          event.preventDefault()
          drawing.onWireShape(wire.id, wireShapeOf(wire) === 'square' ? 'curved' : 'square')
          return
        }
      }
      if (event.key === 'Escape') {
        if (iconsFor) setIconsFor('')
        else if (keysOpen) setKeysOpen(false)
        else if (annoArmed) setAnnoArmed('')
        else if (annoPicked.length) setAnnoPicked([])
        else if (quick) setQuick(null)
        else if (armed) setArmed('')
        else if (tool !== 'pick') setTool('pick')
        else if (pickedIds.length) setPickedIds([])
        else backOut()
        return
      }
      // Delete takes people and shallow software systems drawn by hand off a map.
      if (!drawing && event.key === 'Delete' && handDrawn && !annoPicked.length && pickedIds.length && pickedIds.every((id) => drawnIds.has(id))) {
        event.preventDefault()
        handDrawn.onRemove(pickedIds)
        setPickedIds([])
        return
      }
      // Backspace on a picked annotation takes it away, not the level.
      if (!drawing && event.key === 'Backspace' && !annoPicked.length) backOut()
      if (!event.altKey && (event.key === '0' || event.key === '+' || event.key === '=' || event.key === '-')) {
        event.preventDefault()
        if (event.key === '0') fit()
        else zoomBy(event.key === '-' ? 0.8 : 1.25)
        return
      }
      // f fills the screen with what is under the pointer: an annotation drawn
      // there, or else the card.
      if (plain && (event.key === 'f' || event.key === 'F')) {
        const shape = annotationUnderPointer()
        if (shape || hover) {
          event.preventDefault()
          if (shape) frameBox(shape)
          else frameOn(hover)
          return
        }
      }
      if (!plain) return
      // Letters and numbers pick tools whatever is picked, the way an art
      // program's do. No key writes on anything: that is a double-click.
      const hotkey = event.repeat ? null : hotkeyFor(event, { drawing: Boolean(drawing), annotating: Boolean(annotating && !annotating.frozen) })
      if (!hotkey) return
      event.preventDefault()
      if (hotkey.do === 'tool') pickTool(hotkey.tool)
      else if (hotkey.do === 'shape') armShape(hotkey.kind)
      else if (hotkey.do === 'card') {
        // The numbers count down the card library, so they follow the level.
        const key = holdsCards(focus) ? choices[hotkey.index]?.key : undefined
        if (key) armCard(key)
      } else if (hotkey.do === 'palette') openPalette(!palette)
      else if (hotkey.do === 'keys') setKeysOpen((open) => !open)
      else if (hotkey.do === 'layers') setLayersOpen((open) => !open)
      else if (hotkey.do === 'library') openAnnotations(!annoOpen)
      else if (hotkey.do === 'layer' && annotating?.layers.length) {
        const all = annotating.layers
        const next = all[(all.findIndex((l) => l.id === ready[1]) + hotkey.by + all.length) % all.length]!
        setActiveLayer(next.id)
        setLayerSaid(next.name)
      }
    }
    const up = (event: KeyboardEvent): void => {
      if (event.key === ' ') space.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [backOut, drawing, fit, zoomBy, quick, armed, tool, pickedIds, startEditing, hover, frameOn, frameBox, view, palette, annoOpen, annotating, annoArmed, annoPicked, setPickedIds, keysOpen, focus.level, ready, choices, iconsFor, shapes, wireStyle, handDrawn, drawnIds])

  useEffect(() => {
    if (!layerSaid) return
    const later = setTimeout(() => setLayerSaid(''), 1400)
    return () => clearTimeout(later)
  }, [layerSaid])

  // Typing on something holds it, just as dragging does.
  const typingOn = editing?.id ?? ''
  useEffect(() => {
    if (!together || !typingOn) return
    void together.onHold([typingOn]).then((got) => {
      if (!got) setEditing(null)
    })
    return () => together.onLetGo([typingOn])
  }, [typingOn])
  useEffect(() => {
    if (!together || !annoEditing) return
    void together.onHold([annoEditing]).then((got) => {
      if (!got) setAnnoEditing('')
    })
    return () => together.onLetGo([annoEditing])
  }, [annoEditing])
  const annoDragged = annoPreview ? [...annoPreview.keys()].join(',') : ''
  useEffect(() => {
    if (!together || !annoDragged) return
    void together.onHold(annoDragged.split(','))
    return () => together.onLetGo(annoDragged.split(','))
  }, [annoDragged])
  // Leaving the board in the middle of a drag lets go of what was in hand.
  const togetherNow = useRef(together)
  togetherNow.current = together
  useEffect(
    () => () => {
      const was = gesture.current
      if (was?.type !== 'move') return
      togetherNow.current?.onDragging([])
      togetherNow.current?.onLetGo(was.ids)
    },
    [],
  )

  const worldOf = (event: { clientX: number; clientY: number }): Spot => {
    const rect = frame.current!.getBoundingClientRect()
    const v = seen.current
    return { x: (event.clientX - rect.left - v.x) / v.k, y: (event.clientY - rect.top - v.y) / v.k }
  }
  /** A spot on the screen as a spot on the board. */
  const toWorld = (clientX: number, clientY: number): Spot => worldOf({ clientX, clientY })

  /** The diagram's cards on this level, as annotations see them: something
   *  to line up with and keep beside, never the other way round. */
  const annoCards = useMemo(() => placed.map((p) => ({ id: p.card.id, box: p.box, d: outlineOf(p.card) })), [placed])
  /** The same for any level, with the card open on it, so a line holding that
   *  card still has something to hold. */
  const annoCardsOf = (level: OpenLevel): { id: string; box: Box; d: string }[] => [
    ...level.placed.map((p) => ({ id: p.card.id, box: p.box, d: outlineOf(p.card) })),
    ...(level.open ? [{ id: level.open.card.id, box: level.open.box, d: '' }] : []),
  ]


  // Picking a card lets go of any annotation, and the other way round.
  useEffect(() => {
    if (pickedIds.length) setAnnoPicked([])
  }, [pickedIds.length])

  /** A spot on the board, in the board's own pixels, kept far enough from its
   *  edges that a menu opened there fits. */
  const screenOf = (event: { clientX: number; clientY: number }): Spot => {
    const rect = frame.current!.getBoundingClientRect()
    const MENU_W = 248
    const MENU_H = 380
    return {
      x: Math.max(8, Math.min(event.clientX - rect.left, rect.width - MENU_W)),
      y: Math.max(8, Math.min(event.clientY - rect.top, rect.height - MENU_H)),
    }
  }
  /** The same spot, in the space the cards inside the open card are laid out in. */
  const insideOf = (at: Spot): Spot => ({ x: at.x - shift.x, y: at.y - shift.y })

  const cardUnder = (at: Spot, not = ''): string =>
    placed.find((p) => p.card.id !== not && inBox(at, p.box))?.card.id ?? ''

  /** Holds on to the pointer once a press turns into a drag, and not
   *  before, so a plain click still lands on what was clicked. */
  const capture = (event: PointerEvent<HTMLElement>): void => {
    pending.current = event.pointerId
  }

  /** Pressing a card or a note: picks it, and picks it up. */
  const press = (id: string) => (event: PointerEvent<HTMLElement>): void => {
    if (!canMove || event.button !== 0 || space.current || tool === 'pan') return
    event.stopPropagation()
    setQuick(null)
    setIconsFor('')
    if (editing && editing.id !== id) finishEditing(true)
    if (drawing && tool === 'wire' && children.some((c) => c.id === id)) {
      gesture.current = { type: 'connect', from: id, side: null, moved: false, sx: event.clientX, sy: event.clientY }
      pending.current = event.pointerId
      return
    }
    // Something another member has hold of cannot be picked up.
    if (together?.heldBy.has(id)) return
    const add = event.shiftKey || event.ctrlKey || event.metaKey
    let picked = pickedIds
    if (add) picked = pickedIds.includes(id) ? pickedIds.filter((one) => one !== id) : [...pickedIds, id]
    else if (!pickedIds.includes(id)) picked = [id]
    if (together) picked = picked.filter((one) => !together.heldBy.has(one))
    setPickedIds(picked)
    if (!picked.includes(id)) return
    // Where each card really sits, not shrunk to its name when zoomed out.
    const starts = new Map<string, Box>()
    for (const p of levels[workAt]!.placed) if (picked.includes(p.card.id)) starts.set(p.card.id, { ...p.box, x: p.box.x - shift.x, y: p.box.y - shift.y })
    for (const n of notes) if (picked.includes(n.id)) starts.set(n.id, { x: n.x, y: n.y, w: 180, h: 60 })
    // Alt and drag leaves the originals where they are and carries copies,
    // the way a diagram tool does.
    let carried = picked
    if (event.altKey && drawing) {
      const copies = drawing.onDuplicate(picked, 0)
      const order = [...starts.keys()]
      const copied = new Map<string, Box>()
      order.forEach((was, i) => {
        const copy = copies[i]
        if (copy) copied.set(copy, starts.get(was)!)
      })
      starts.clear()
      for (const [key, box] of copied) starts.set(key, box)
      carried = copies
      drawing.onPick(copies)
    }
    gesture.current = {
      type: 'move',
      ids: carried,
      grab: worldOf(event),
      starts,
      moved: false,
      sx: event.clientX,
      sy: event.clientY,
      copied: Boolean(drawing) && event.altKey,
    }
    pending.current = event.pointerId
  }

  /** Pressing a handle on the open card, to change how much room it has. */
  const pressGrip = (depth: number, id: string, grip: Grip) => (event: PointerEvent<HTMLSpanElement>): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    if (editing) finishEditing(true)
    setQuick(null)
    setMenu(null)
    gesture.current = { type: 'resize', id, depth, grip, grab: worldOf(event), start: levels[depth]!.room, moved: false }
    pending.current = event.pointerId
  }

  /** Pressing a wire's sentence: picks the wire, and picks the sentence up,
   *  so an explainer sitting on top of something can be moved off it. Its
   *  spot is its middle, which is how it is drawn. */
  const pressSaid = (key: string, at: Spot) => (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || space.current || tool === 'pan') return
    const one = shapes.inner.find((each) => each.key === key)
    const ref = one ? wireRef(one) : ''
    const pick = (): void => {
      if (ref) setPickedIds(event.shiftKey ? [...pickedIds, ref] : [ref])
    }
    if (!canMove) {
      // On a map that is only shown, pressing a sentence just picks its wire.
      event.stopPropagation()
      pick()
      return
    }
    event.stopPropagation()
    setQuick(null)
    if (editing && editing.id !== key) finishEditing(true)
    pick()
    const starts = new Map<string, Box>([[key, { x: at.x - shift.x, y: at.y - shift.y, w: 0, h: 0 }]])
    gesture.current = {
      type: 'move',
      ids: [key],
      grab: worldOf(event),
      starts,
      moved: false,
      sx: event.clientX,
      sy: event.clientY,
      free: true,
    }
    pending.current = event.pointerId
  }

  const pressHandle = (id: string) => (side: Side, event: PointerEvent<HTMLSpanElement>): void => {
    if (!drawing) return
    setQuick(null)
    gesture.current = { type: 'connect', from: id, side, moved: false, sx: event.clientX, sy: event.clientY }
    pending.current = event.pointerId
  }

  /** Pressing a hub, to wire it to a part inside the card. */
  const pressHub = (id: string) => (event: PointerEvent<HTMLElement>): void => {
    if (!drawing || event.button !== 0) return
    event.stopPropagation()
    setQuick(null)
    if (editing) finishEditing(true)
    gesture.current = { type: 'connect', from: id, side: null, moved: false, sx: event.clientX, sy: event.clientY }
    pending.current = event.pointerId
  }

  /** What a wire being drawn lands on: a card, or a hub, unless that hub runs
   *  the wrong way for the end being moved. Two hubs never join. */
  const landing = (at: Spot, from: string, end?: 'from' | 'to'): string => {
    const reach = 16 / seen.current.k
    if (!endsAtHub(from)) {
      const hub = hubsHere.find((one) => Math.hypot(one.at.x - at.x, one.at.y - at.y) < reach)
      if (hub && (!end || (end === 'from') === hub.into)) return hub.id
    }
    return cardUnder(at, from)
  }

  /** The side of a card a wire is plugged into: the one it is let go near.
   *  Let go further in, or on a hub, it holds no side, and meets whichever
   *  side faces the other end. */
  const pluggedInto = (target: string, at: Spot): Side | undefined => {
    const box = shapes.boxes.get(target)
    if (!box || endsAtHub(target) || shapes.hubs.some((hub) => hub.id === target)) return undefined
    const side = facing(box, at)
    const edge = sideOf(box, side)
    const off = side === 'n' || side === 's' ? Math.abs(at.y - edge.y) : Math.abs(at.x - edge.x)
    return off < 28 / seen.current.k ? side : undefined
  }

  /** Pressing the middle of one piece of a picked right-angle wire, to drag
   *  it square to the way it runs. */
  const pressPiece = (wireId: string, key: string, route: Spot[], piece: number) => (event: PointerEvent<SVGRectElement>): void => {
    if (!drawing || event.button !== 0) return
    event.stopPropagation()
    setQuick(null)
    const p = route[piece]!
    const q = route[piece + 1]!
    gesture.current = { type: 'bend', id: wireId, key, route, piece, across: p.y === q.y, shift, moved: false, sx: event.clientX, sy: event.clientY }
    pending.current = event.pointerId
  }

  /** Splits a piece of a right-angle wire where it is double-clicked, so
   *  either half can then be moved on its own. */
  const splitAt = (wireId: string, route: Spot[], at: Spot): void => {
    if (!drawing) return
    const snap = (v: number, by: number): number => Math.round((v - by) / GRID) * GRID + by
    const split = addBend(route, pieceOf(route, at), { x: snap(at.x, shift.x), y: snap(at.y, shift.y) })
    if (split !== route) drawing.onBend(wireId, split.slice(1, -1).map((p) => ({ x: p.x - shift.x, y: p.y - shift.y })))
  }

  /** How far each end of a picked right-angle wire may slide along the side of
   *  the card it meets, kept a little in from the corners. */
  const endRoom = (wire: { from: string; to: string }, route: Spot[]): EndRoom => {
    const span = (id: string, a: Spot, b: Spot): [number, number] | undefined => {
      const box = shapes.boxes.get(id)
      if (!box || endsAtHub(id)) return undefined
      // Clear of a card's rounded corners.
      const inset = 16
      // An end piece running across meets a side that runs down, and slides down it.
      return a.y === b.y ? [box.y + inset, box.y + box.h - inset] : [box.x + inset, box.x + box.w - inset]
    }
    const from = span(wire.from, route[0]!, route[1]!)
    const to = span(wire.to, route.at(-2)!, route.at(-1)!)
    return { ...(from ? { from } : {}), ...(to ? { to } : {}) }
  }

  /** Takes one piece of a right-angle wire out where its handle is
   *  double-clicked, and the turn at each end of it, where the wire still runs
   *  true without it, sliding an end along its side if it must. A wire left
   *  with no turns of its own finds its own way. One undo puts it back. */
  const takeOut = (wire: { id?: string; from: string; to: string }, route: Spot[], piece: number): void => {
    if (!drawing || !wire.id) return
    const fewer = takePieceOut(route, piece, endRoom(wire, route))
    if (!fewer) return
    const id = wire.id
    let joined = false
    for (const end of ['from', 'to'] as const) {
      const was = end === 'from' ? route[0]! : route.at(-1)!
      const now = end === 'from' ? fewer[0]! : fewer.at(-1)!
      const box = shapes.boxes.get(wire[end])
      if (!box || (was.x === now.x && was.y === now.y)) continue
      // The side the end meets, from the way its piece runs.
      const [p, q] = end === 'from' ? [fewer[0]!, fewer[1]!] : [fewer.at(-1)!, fewer.at(-2)!]
      const side: Side = p.y === q.y ? (q.x > p.x ? 'e' : 'w') : q.y > p.y ? 's' : 'n'
      const flat = side === 'n' || side === 's'
      drawing.onRewire(id, end, wire[end], side, (flat ? now.x - box.x : now.y - box.y) / (flat ? box.w : box.h))
      joined = true
    }
    const bends = fewer.slice(1, -1).map((p) => ({ x: p.x - shift.x, y: p.y - shift.y }))
    drawing.onBend(id, bends.length ? bends : undefined, joined)
  }

  /** Where along a side of a card a wire's end was let go, as a share of the
   *  side, on the grid of the level when the wire is drawn square. */
  const shareAlong = (target: string, side: Side, at: Spot): number | undefined => {
    const box = shapes.boxes.get(target)
    if (!box) return undefined
    const flat = side === 'n' || side === 's'
    const raw = flat ? at.x : at.y
    const by = flat ? shift.x : shift.y
    const spot = drawAs === 'square' ? Math.round((raw - by) / GRID) * GRID + by : raw
    const share = (spot - (flat ? box.x : box.y)) / (flat ? box.w : box.h)
    // Near the middle is the middle, so a wire put back there runs as before.
    if (Math.abs(share - 0.5) < 0.04) return undefined
    return Math.round(Math.max(0.04, Math.min(0.96, share)) * 1000) / 1000
  }

  /** Pressing one end of a picked wire, to point it at another card. */
  const pressEnd = (wireId: string, end: 'from' | 'to', other: string) => (event: PointerEvent<SVGCircleElement>): void => {
    if (!drawing) return
    event.stopPropagation()
    gesture.current = { type: 'connect', from: other, side: null, rewire: { id: wireId, end }, moved: false, sx: event.clientX, sy: event.clientY }
    pending.current = event.pointerId
  }

  /** A new card of the same kind as one already there, put on one side of
   *  it, wired from it, and straight into writing its name. */
  const besideOf = (id: string, side: Side): void => {
    const source = laid.find((p) => p.card.id === id)
    if (!source) return
    const box = { ...source.box, x: source.box.x - shift.x, y: source.box.y - shift.y }
    const size = sizeOf(source.card)
    const gapAcross = Math.max(200, size.w * 0.7)
    const gapDown = Math.max(120, size.h * 0.8)
    const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    const at =
      side === 'e'
        ? { x: centre.x + box.w / 2 + gapAcross + size.w / 2, y: centre.y }
        : side === 'w'
          ? { x: centre.x - box.w / 2 - gapAcross - size.w / 2, y: centre.y }
          : side === 's'
            ? { x: centre.x, y: centre.y + box.h / 2 + gapDown + size.h / 2 }
            : { x: centre.x, y: centre.y - box.h / 2 - gapDown - size.h / 2 }
    placeAt(at, source.card.kind, id, source.card.look)
  }

  /** The menu for a right-click, on what is under the pointer or the board. */
  const openMenu = (event: { clientX: number; clientY: number }, at: Spot): void => {
    const card = cardUnder(at)
    const note = noteBoxes.find((n) => inBox(at, n.box))?.note.id ?? ''
    // A wire is under the pointer by its sentence, or, square, by its line.
    const reach = 8 / seen.current.k
    const wire = drawing
      ? (shapes.inner.find(({ wire, key, at: said, shape }) => {
          if (!wire.id) return false
          const size = sizes[key] ?? { w: sentenceWidth(wire), h: 24 }
          if (inBox(at, { x: said.x - size.w / 2, y: said.y - size.h / 2, w: size.w, h: size.h })) return true
          if (!shape.route) return false
          const near = nearestOn(shape.route, at)
          return Math.hypot(near.x - at.x, near.y - at.y) < reach
        })?.wire.id ?? '')
      : ''
    const under = wire || card || note
    let ids = pickedIds
    if (under && !pickedIds.includes(under)) {
      ids = [under]
      setPickedIds(ids)
    } else if (!under) ids = []
    const rect = frame.current!.getBoundingClientRect()
    setMenu({
      screen: {
        x: Math.max(8, Math.min(event.clientX - rect.left, rect.width - 240)),
        y: Math.max(8, Math.min(event.clientY - rect.top, rect.height - 320)),
      },
      inside: insideOf(at),
      ids,
    })
  }

  /** The level under a spot on the board: the innermost open card it is in. */
  const levelAt = (at: Spot): number => {
    for (let depth = shown.length - 1; depth >= 1; depth -= 1)
      if (inBox(at, shown[depth - 1]!.open?.box ?? { x: 0, y: 0, w: 0, h: 0 })) return depth
    return 0
  }

  /** The annotations a box catches, added to what was picked before, on one
   *  level only: the first with something in the box, starting with the level
   *  under the start of the box, then the card open now, then outwards. Where
   *  the box starts decides little, because annotations sit wherever a person
   *  put them, and that is often out past the border of the room they belong to. */
  const annosPicked = (box: Box, depth: number, before: string[]): string[] => {
    const levels = [...new Set([depth, workAt, ...shown.map((_, i) => workAt - 1 - i).filter((i) => i >= 0)])]
    const hit = levels.find((i) => annosCaught(box, i).length > 0)
    if (hit === undefined) return before
    const here = shown[hit]!.card.id
    return [...new Set([...before.filter((id) => annoLevel.get(id) === here), ...annosCaught(box, hit)])]
  }

  /** The annotations a box catches on one level, leaving out any not drawn. */
  const annosCaught = (box: Box, depth: number): string[] => {
    const level = shown[depth]
    if (!annotating || !level) return []
    return caughtBy(box, drawnAmong(annotating.layers, level.card.id, level.shift, annoCardsOf(level), level.annoBoxes, notDrawn))
  }

  /** The annotations drawn on the level in hand, where they sit on the board. */
  const drawnHere = useMemo(
    () => (annotating ? drawnAmong(annotating.layers, focus.id, shift, annoCardsOf(working), working.annoBoxes, notDrawn) : []),
    [annotating?.layers, focus.id, shift.x, shift.y, working, notDrawn],
  )

  // A frame an agent drew round some cards is fitted to them the first time
  // the level is shown, and is an ordinary frame from then on.
  useEffect(() => {
    if (!annotating || annotating.frozen) return
    const level = levels[workAt]
    if (!level) return
    const fits = new Map<string, Box>()
    for (const layer of annotating.layers)
      for (const a of layer.items) {
        if (a.at !== focus.id || !a.around?.length) continue
        const box = aroundBox(a.around.map((id) => level.natural.find((p) => p.card.id === id)?.box))
        if (box) fits.set(a.id, box)
      }
    if (!fits.size) return
    const fitted = annotating.layers.map((layer) => ({
      ...layer,
      items: layer.items.map((a) => {
        const box = fits.get(a.id)
        if (!box) return a
        const { around: _, ...rest } = a
        return { ...rest, x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) }
      }),
    }))
    annotating.onChange(fitted, 'pin')
  }, [annotating?.layers, levels, workAt, focus.id])

  /** What the level in hand shows, in its own space, for an agent to be told. */
  const seenHere = useMemo(
    (): Seen[] => [
      ...placed.map((p) => ({ id: p.card.id, what: p.card.kind || p.card.level, name: p.card.name, x: p.box.x - shift.x, y: p.box.y - shift.y, w: p.box.w, h: p.box.h })),
      ...drawnHere.map((d) => {
        const [a, b] = d.ends ?? [null, null]
        const box = a && b ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) } : d.box
        return { id: d.a.id, what: shapeOf(d.a.kind).name.toLowerCase(), name: d.a.text.replace(/\s+/g, ' ').trim(), x: box.x - shift.x, y: box.y - shift.y, w: box.w, h: box.h }
      }),
    ],
    [placed, drawnHere, shift.x, shift.y],
  )
  /** What is under a spot on the board: a note or a shape first, then a card,
   *  then a frame it is drawn in. */
  const overAt = (spot: { x: number; y: number }): string => {
    const inside = (b: Box): boolean => spot.x >= b.x && spot.x <= b.x + b.w && spot.y >= b.y && spot.y <= b.y + b.h
    const notes = drawnHere.filter((d) => !d.ends && inside(d.box))
    const loose = notes.find((d) => !shapeOf(d.a.kind).behind)
    if (loose) return loose.a.id
    const card = [...placed].reverse().find((p) => inside(p.box))
    if (card) return card.card.id
    return notes[0]?.a.id ?? ''
  }
  const pointerAt = useRef<{ x: number; y: number } | null>(null)
  const pickedNow = [...pickedIds, ...annoPicked]
  const tellLooking = (): void => {
    const at = pointerAt.current
    together?.onLooking?.({
      inside: focus.id,
      ...(at ? { x: Math.round(at.x - shift.x), y: Math.round(at.y - shift.y) } : {}),
      over: at ? overAt(at) : '',
      picked: pickedNow,
      seen: seenHere,
    })
  }
  useEffect(tellLooking, [focus.id, pickedNow.join(','), seenHere])

  const down = (event: PointerEvent<HTMLDivElement>): void => {
    // Holding Shift draws a box to pick with, on a drawing or over a map, and
    // it works out around the open card too, where annotations can be picked
    // though nothing else can (ADR 0042).
    if (
      event.button === 0 &&
      (drawing || annotating) &&
      !armed &&
      tool === 'pick' &&
      !space.current &&
      (event.shiftKey || event.ctrlKey || event.metaKey)
    ) {
      const depth = levelAt(worldOf(event))
      if (editing) finishEditing(true)
      setQuick(null)
      setIconsFor('')
      setMenu(null)
      gesture.current = { type: 'pick', from: worldOf(event), base: pickedIds, annoBase: annoPicked, depth, moved: false }
      capture(event)
      return
    }
    // Out around the open card nothing else can be touched, but the board still
    // moves. A card picked from the library is of the level in hand, so it
    // stays there and the open card grows to reach it.
    if (!armed && levelAt(worldOf(event)) !== workAt) {
      if (editing) finishEditing(true)
      setAnnoPicked([])
      setQuick(null)
      setMenu(null)
      gesture.current = { type: 'pan', x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false, button: event.button }
      capture(event)
      return
    }
    setAnnoPicked([])
    setQuick(null)
    setIconsFor('')
    if (editing) finishEditing(true)
    setMenu(null)
    const panning = event.button === 1 || event.button === 2 || space.current || tool === 'pan'
    if (panning) {
      gesture.current = { type: 'pan', x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false, button: event.button }
      capture(event)
      return
    }
    if (event.button !== 0) return
    if (drawing && armed) {
      placeAt(insideOf(worldOf(event)), armed)
      if (!event.shiftKey) setArmed('')
      dragged.current = true
      return
    }
    if (drawing && tool === 'note') {
      noteAt(insideOf(worldOf(event)))
      setTool('pick')
      dragged.current = true
      return
    }
    if (!drawing && tool === 'area') {
      gesture.current = { type: 'zoombox', from: worldOf(event) }
      capture(event)
      return
    }
    gesture.current = { type: 'pan', x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false, button: event.button }
    capture(event)
  }

  const move = (event: PointerEvent<HTMLDivElement>): void => {
    if (together) {
      const here = worldOf(event)
      together.onCursor(focus.id, here.x - shift.x, here.y - shift.y)
      pointerAt.current = here
      if (together.onLooking) tellLooking()
    }
    const now = gesture.current
    if (!now) return
    lastPointer.current = { clientX: event.clientX, clientY: event.clientY }
    const at = worldOf(event)
    const hold = (): void => {
      if (pending.current === null) return
      try {
        frame.current?.setPointerCapture(pending.current)
      } catch {
        // A pointer the browser will not hand over still works within the board.
      }
      pending.current = null
    }
    if (now.type === 'pan') {
      const dx = event.clientX - now.x
      const dy = event.clientY - now.y
      if (!now.moved && Math.hypot(dx, dy) < 4) return
      now.moved = true
      hold()
      setView((v) => ({ ...v, x: now.vx + dx, y: now.vy + dy }))
      return
    }
    if (now.type === 'zoombox' || now.type === 'pick') {
      const box = { x: Math.min(now.from.x, at.x), y: Math.min(now.from.y, at.y), w: Math.abs(at.x - now.from.x), h: Math.abs(at.y - now.from.y) }
      if (now.type === 'pick') {
        if (!now.moved && box.w * seen.current.k < 4 && box.h * seen.current.k < 4) return
        now.moved = true
        hold()
        // Cards and annotations cannot be picked together. A box started in
        // the open card goes for its cards first, and one started out around
        // it for annotations first. Only the open card's own cards can be picked.
        const cards = drawing
          ? [
              ...placed.filter((p) => overlaps(box, p.box)).map((p) => p.card.id),
              ...noteBoxes.filter((n) => overlaps(box, n.box)).map((n) => n.note.id),
            ]
          : []
        const annos = annosPicked(box, now.depth, now.annoBase)
        const caught = now.depth === workAt || !annos.some((id) => !now.annoBase.includes(id)) ? cards : []
        setAnnoPicked(caught.length ? now.annoBase : annos)
        setLive({ marquee: box, picked: [...new Set([...now.base, ...caught])] })
      } else {
        hold()
        setLive({ marquee: box })
      }
      return
    }
    if (now.type === 'move') {
      if (!now.moved && Math.hypot(event.clientX - now.sx, event.clientY - now.sy) < 3) return
      if (!now.moved && together) {
        // Lost to someone a moment quicker: the drag stops, and nothing moves.
        void together.onHold(now.ids).then((got) => {
          if (got || gesture.current !== now) return
          gesture.current = null
          setLive({})
          together.onDragging([])
        })
      }
      now.moved = true
      hold()
      let dx = at.x - now.grab.x
      let dy = at.y - now.grab.y
      if (now.free) {
        const moves = new Map<string, Spot>()
        for (const [id, box] of now.starts) moves.set(id, { x: box.x + dx, y: box.y + dy })
        setLive({ moves })
        together?.onDragging([...moves].map(([id, spot]) => ({ id, ...spot })))
        return
      }
      // The group lines up with cards that are staying put: an edge or a
      // centre comes within a few pixels of another's and settles on it.
      const group = boundsOf([...now.starts.values()].map((b) => ({ ...b, x: b.x + shift.x + dx, y: b.y + shift.y + dy })))
      const still = placed.filter((p) => !now.ids.includes(p.card.id)).map((p) => p.box)
      const near = SNAP_PX / seen.current.k
      const lines = { x: [] as number[], y: [] as number[] }
      const xs = [group.x, group.x + group.w / 2, group.x + group.w]
      const ys = [group.y, group.y + group.h / 2, group.y + group.h]
      let bestX: { by: number; line: number } | null = null
      let bestY: { by: number; line: number } | null = null
      for (const box of still) {
        for (const x of [box.x, box.x + box.w / 2, box.x + box.w])
          for (const mine of xs) if (Math.abs(x - mine) < near && (!bestX || Math.abs(x - mine) < Math.abs(bestX.by))) bestX = { by: x - mine, line: x }
        for (const y of [box.y, box.y + box.h / 2, box.y + box.h])
          for (const mine of ys) if (Math.abs(y - mine) < near && (!bestY || Math.abs(y - mine) < Math.abs(bestY.by))) bestY = { by: y - mine, line: y }
      }
      const first = [...now.starts.values()][0]!
      if (bestX) {
        dx += bestX.by
        lines.x.push(bestX.line)
      } else dx = Math.round((first.x + dx) / GRID) * GRID - first.x
      if (bestY) {
        dy += bestY.by
        lines.y.push(bestY.line)
      } else dy = Math.round((first.y + dy) / GRID) * GRID - first.y
      const moves = new Map<string, Spot>()
      for (const [id, box] of now.starts) moves.set(id, { x: box.x + dx, y: box.y + dy })
      // One card held over another that can hold it goes in when let go.
      const lone = now.ids.length === 1 && !now.copied ? now.ids[0]! : ''
      const over = lone && drawing?.onInside ? cardUnder(at, lone) : ''
      const into = over && !drawing?.locked?.some((one) => one === lone || one === over) && drawing?.canInside?.(lone, over) ? over : undefined
      setLive({ moves, guides: into ? { x: [], y: [] } : lines, ...(into ? { into } : {}) })
      together?.onDragging([...moves].map(([id, spot]) => ({ id, ...spot })))
      return
    }
    if (now.type === 'bend') {
      if (!now.moved && Math.hypot(event.clientX - now.sx, event.clientY - now.sy) < 3) return
      now.moved = true
      hold()
      // The piece settles on the grid of the level it is drawn on.
      const to = now.across ? Math.round((at.y - now.shift.y) / GRID) * GRID + now.shift.y : Math.round((at.x - now.shift.x) / GRID) * GRID + now.shift.x
      setLive({ bend: { key: now.key, route: dragPiece(now.route, now.piece, to) } })
      return
    }
    if (now.type === 'resize') {
      const dx = at.x - now.grab.x
      const dy = at.y - now.grab.y
      now.moved = true
      hold()
      const card = trail[now.depth]
      if (!card) return
      setLive({ room: { id: now.id, box: resized(now.start, now.grip, dx, dy, sizeOf(card)) } })
      return
    }
    if (now.type === 'connect') {
      // A wire is drawn once the pointer has really moved; a press and
      // release on a dot is a click, which adds a card beside.
      if (!now.moved && Math.hypot(event.clientX - now.sx, event.clientY - now.sy) < 4) return
      now.moved = true
      hold()
      const source = shapes.boxes.get(now.from)
      if (!source) return
      const target = landing(at, now.from, now.rewire?.end)
      const targetBox = target ? shapes.boxes.get(target) : undefined
      const from = now.side ? sideOf(source, now.side) : sideOf(source, facing(source, at))
      const plugged = target ? pluggedInto(target, at) : undefined
      const share = target && plugged && now.rewire ? shareAlong(target, plugged, at) : undefined
      const to = targetBox
        ? share !== undefined && plugged
          ? spotOn(targetBox, plugged, share)
          : sideOf(targetBox, plugged ?? facing(targetBox, sideOf(source, 'e')))
        : at
      setLive({ line: { from, to, target } })
    }
  }

  // Carrying something to the edge of the board moves the board along, so
  // a card, a wire or a pick box can go past what is on screen.
  const moveNow = useRef(move)
  moveNow.current = move
  useEffect(() => {
    let frameId = 0
    const EDGE = 36
    const FASTEST = 18
    const tick = (): void => {
      frameId = requestAnimationFrame(tick)
      const now = gesture.current
      const at = lastPointer.current
      const el = frame.current
      if (!now || !at || !el || now.type === 'pan' || now.type === 'zoombox') return
      if (now.type !== 'pick' && !now.moved) return
      const rect = el.getBoundingClientRect()
      const push = (near: number): number => (near < EDGE ? Math.ceil(((EDGE - near) / EDGE) * FASTEST) : 0)
      const dx = push(at.clientX - rect.left) - push(rect.right - at.clientX)
      const dy = push(at.clientY - rect.top) - push(rect.bottom - at.clientY)
      if (!dx && !dy) return
      const v = seen.current
      const next = { ...v, x: v.x + dx, y: v.y + dy }
      seen.current = next
      setView(next)
      moveNow.current(at as PointerEvent<HTMLDivElement>)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [])

  /** The level as it now stands, for a map to keep beside it: every card
   *  where it sits, so moving one never shuffles the rest, and every
   *  sentence a person has moved, less those a moved card has let go of. */
  const lettingGo = (moves: Map<string, Spot>): string[] =>
    levels[workAt]!.wires.map(keyOf).filter((key, i) => {
      const wire = levels[workAt]!.wires[i]!
      return !moves.has(key) && (moves.has(wire.from) || moves.has(wire.to))
    })
  const levelNow = (moves: Map<string, Spot>): Arrangement => [
    ...levels[workAt]!.natural.map((p) => {
      const to = moves.get(p.card.id)
      return { id: p.card.id, x: Math.round(to?.x ?? p.box.x), y: Math.round(to?.y ?? p.box.y) }
    }),
    ...shapes.inner
      .filter((one) => moves.has(one.key) || (one.wire.x !== undefined && !lettingGo(moves).includes(one.key)))
      .map((one) => {
        const to = moves.get(one.key) ?? { x: one.wire.x!, y: one.wire.y! }
        return { id: one.key, x: Math.round(to.x), y: Math.round(to.y) }
      }),
  ]

  /** Keeps how much room an open card has: on the sketch, or beside the map. */
  const keepRoom = (depth: number, id: string, room: Box, join = false): void => {
    defaults.current.set(id, room)
    if (drawing) drawing.onRoom(trail.slice(0, depth + 1).map((card) => card.id), room, join)
    else rearranging?.onMove([{ id: roomKey(id), ...room }])
  }

  const up = (event: PointerEvent<HTMLDivElement>): void => {
    lastPointer.current = null
    const now = gesture.current
    gesture.current = null
    pending.current = null
    if (clearWaits.current) {
      const ownOnly = clearWaits.current === 'own'
      clearWaits.current = ''
      setTimeout(() => clearOfCoverNow.current(ownOnly), 0)
    }
    const shown = live
    setLive({})
    if (!now) return
    const at = worldOf(event)
    if (now.type === 'pan') {
      dragged.current = now.moved
      // A right-click on the board inside the level in hand opens its menu: on a
      // map that is only shown, only on the board itself, where it says how
      // to look rather than what to change.
      // Read where it was pressed, as the board was then: a panel coming out
      // for what the press picked may have slid the board since.
      const rect = frame.current!.getBoundingClientRect()
      const pressed = { x: (now.x - rect.left - now.vx) / seen.current.k, y: (now.y - rect.top - now.vy) / seen.current.k }
      if (!now.moved && now.button === 2 && levelAt(pressed) === workAt && (canMove || !cardUnder(pressed)))
        openMenu({ clientX: now.x, clientY: now.y }, pressed)
      // A click on the empty board, not a drag, lets go of what is picked,
      // and with it the focus a pick holds.
      else if (!now.moved && now.button === 0 && (!canMove || tool === 'pick')) setPickedIds([])
      return
    }
    if (now.type === 'zoombox') {
      const box = shown.marquee
      if (box && box.w > 20 && box.h > 20) {
        const el = frame.current!
        const k = Math.min(el.clientWidth / box.w, el.clientHeight / box.h, 4)
        setView({ k, x: el.clientWidth / 2 - (box.x + box.w / 2) * k, y: el.clientHeight / 2 - (box.y + box.h / 2) * k })
        setTool('pick')
      }
      return
    }
    if (now.type === 'pick') {
      dragged.current = now.moved
      if (now.moved) {
        const cards = shown.picked ?? now.base
        const added = cards.length > now.base.length
        // Whatever the box caught is what is picked: cards or annotations.
        setPickedIds(added || !annoPicked.some((id) => !now.annoBase.includes(id)) ? cards : [])
        return
      }
      // A Shift-click out around the open card, where an annotation cannot
      // hear the press itself, picks it or lets it go.
      if (now.depth !== workAt) {
        const was = now.annoBase
        const after = annosPicked({ x: at.x, y: at.y, w: 0, h: 0 }, now.depth, was)
        if (after.some((id) => !was.includes(id))) {
          setAnnoPicked(after)
          setPickedIds([])
          dragged.current = true
        }
      }
      return
    }
    if (now.type === 'resize') {
      dragged.current = now.moved
      if (now.moved) keepRoom(now.depth, now.id, levels[now.depth]!.room)
      return
    }
    if (now.type === 'bend') {
      dragged.current = now.moved
      const route = shown.bend?.route
      if (now.moved && route && drawing) drawing.onBend(now.id, route.slice(1, -1).map((p) => ({ x: p.x - now.shift.x, y: p.y - now.shift.y })))
      return
    }
    if (now.type === 'move') {
      if (now.moved) {
        together?.onDragging([])
        together?.onLetGo(now.ids)
      }
      if (now.moved && shown.into && drawing?.onInside) {
        drawing.onInside(now.ids[0]!, shown.into)
        dragged.current = true
        return
      }
      if (now.moved && shown.moves) {
        // Whatever was carried past the edge of the card it is in has made
        // that card bigger, and it stays that way when the thing comes back.
        const room = workAt > 0 && !now.free ? levels[workAt]!.room : null
        const before = room ? (roomGiven(focus) ?? defaults.current.get(focus.id)) : undefined
        const grew = room && !(before && before.x === room.x && before.y === room.y && before.w === room.w && before.h === room.h)
        if (drawing) {
          drawing.onMove([...shown.moves].map(([id, spot]) => ({ id, x: spot.x, y: spot.y })), now.copied)
          if (room && grew) keepRoom(workAt, focus.id, room, true)
        } else {
          rearranging?.onMove([...levelNow(shown.moves), ...(room && grew ? [{ id: roomKey(focus.id), ...room }] : [])], lettingGo(shown.moves))
          if (room && grew) defaults.current.set(focus.id, room)
        }
        dragged.current = true
      }
      return
    }
    if (now.type === 'connect' && drawing) {
      dragged.current = true
      if (!now.moved) {
        // A click on a dot, not a drag: a card of the same kind on that side,
        // wired to this one, the way a diagram tool's quick-add arrows work.
        if (now.side && !now.rewire) besideOf(now.from, now.side)
        return
      }
      const target = landing(at, now.from, now.rewire?.end)
      const plugged = target ? pluggedInto(target, at) : undefined
      if (now.rewire) {
        if (target) {
          drawing.onRewire(now.rewire.id, now.rewire.end, target, plugged, plugged ? shareAlong(target, plugged, at) : undefined)
          // Tab while it was in hand switched its shape.
          const was = shapes.inner.find((x) => x.wire.id === now.rewire!.id)?.wire
          if (was && wireShapeOf(was) !== drawAs) drawing.onWireShape?.(now.rewire.id, drawAs, true)
        }
        return
      }
      if (target) {
        // A wire with a hub at one end runs the way the hub's own wire does.
        const hub = shapes.hubs.find((one) => one.id === target || one.id === now.from)
        const other = hub?.id === target ? now.from : target
        const [from, to] = hub ? (hub.into ? [hub.id, other] : [other, hub.id]) : [now.from, target]
        // Each end keeps the side it was plugged into: the dot it was drawn
        // from, and the side it was let go on.
        const sideAt = new Map<string, Side | undefined>([
          [now.from, now.side ?? undefined],
          [target, plugged],
        ])
        const id = drawing.onWire(from, to, hub?.kind, { from: sideAt.get(from), to: sideAt.get(to) }, drawAs === wireStyle ? undefined : drawAs)
        drawing.onPick([id])
        return
      }
      // A wire let go on empty board asks what it reaches, and makes it.
      setQuick({ screen: screenOf(event), inside: insideOf(at), from: now.from })
    }
  }

  // A kind lifted from the library follows the pointer until it is let go.
  useEffect(() => {
    if (!lifting) return
    const follow = (event: globalThis.PointerEvent): void =>
      setLifting((was) =>
        was ? { ...was, x: event.clientX, y: event.clientY, moved: was.moved || Math.hypot(event.clientX - was.x, event.clientY - was.y) > 4 } : was,
      )
    const drop = (event: globalThis.PointerEvent): void => {
      const rect = frame.current?.getBoundingClientRect()
      const was = lifting
      setLifting(null)
      if (!was || !rect) return
      const over = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
      if (over && (was.moved || Math.hypot(event.clientX - was.x, event.clientY - was.y) > 4)) {
        placeAt(insideOf(worldOf(event)), was.kind)
        setArmed('')
      }
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', drop)
    return () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', drop)
    }
  }, [lifting, placeAt, shift])

  /** Annotations pressed on the level they belong to, by that level's card. */
  const annoLevel = useMemo(
    () => new Map((annotating?.layers ?? []).flatMap((layer) => layer.items.map((item) => [item.id, item.at] as const))),
    [annotating?.layers],
  )

  const empty = children.length === 0 && notes.length === 0
  const screen: Box = {
    x: -view.x / view.k,
    y: -view.y / view.k,
    w: (frame.current?.clientWidth ?? 0) / view.k,
    h: (frame.current?.clientHeight ?? 0) / view.k,
  }

  /** What is picked, and where its bar floats, on the screen. */
  const picking = useMemo((): { what: Picking; box: Box } | null => {
    if (!drawing || pickedIds.length === 0 || editing || menu || live.moves || live.marquee) return null
    if (pickedIds.length > 1) {
      const boxes = [
        ...placed.filter((p) => pickedIds.includes(p.card.id)).map((p) => p.box),
        ...noteBoxes.filter((n) => pickedIds.includes(n.note.id)).map((n) => n.box),
      ]
      if (!boxes.length) return null
      return {
        what: { what: 'many', ids: pickedIds, cards: placed.filter((p) => pickedIds.includes(p.card.id)).length },
        box: boundsOf(boxes),
      }
    }
    const id = pickedIds[0]!
    const card = placed.find((p) => p.card.id === id)
    if (card)
      return {
        what: {
          what: 'card',
          id,
          kind: card.card.kind,
          look: lookOf(card.card) ?? (restyles(card.card) ? BLANK_LOOK : undefined),
          restyles: restyles(card.card),
          level: card.card.level,
          page: card.card.kind === 'page',
          opens: canOpen(card.card),
          ...(drawing.storeEditor && holdsStores(card.card)
            ? { stores: isStore(card.card.kind) ? ('store' as const) : ('database' as const) }
            : {}),
        },
        box: card.box,
      }
    const wire = shapes.inner.find((one) => one.wire.id === id)
    if (wire) {
      const size = sizes[wire.key] ?? { w: 160, h: 24 }
      return { what: { what: 'wire', id, kind: wire.wire.kind, shape: wireShapeOf(wire.wire) }, box: { x: wire.at.x - size.w / 2, y: wire.at.y - size.h / 2, ...size } }
    }
    const note = noteBoxes.find((n) => n.note.id === id)
    return note ? { what: { what: 'note', id }, box: note.box } : null
  }, [drawing, pickedIds, editing, menu, live, placed, noteBoxes, shapes, sizes])

  /** Everything on this level the person has moved, for putting back. */
  const movedHere = (): string[] =>
    (rearranging?.spots ?? [])
      .map((spot) => spot.id)
      .filter((id) => children.some((c) => c.id === id) || shapes.inner.some((one) => one.key === id))

  /** Zooms to a scale about a spot on the board's screen, its middle if none. */
  const zoomTo = (k: number, at?: Spot): void => {
    const el = frame.current
    if (!el) return
    const cx = at?.x ?? el.clientWidth / 2
    const cy = at?.y ?? el.clientHeight / 2
    glide({ k, x: cx - ((cx - view.x) / view.k) * k, y: cy - ((cy - view.y) / view.k) * k })
  }

  /** How to look at the board, at the foot of the menu on the empty board:
   *  fit, true size, out a level, and how wires are drawn, a rare choice for
   *  the whole board. */
  const lookItems = (at: Spot): MenuItem[] => [
    { name: 'Fit it all on screen', glyph: 'fit', keys: '0', act: fit },
    { name: 'Zoom to 100%', glyph: 'in', act: () => zoomTo(1, at) },
    ...(workAt > 0 ? [{ name: 'Out a level', glyph: 'up' as const, keys: 'Esc', act: backOut }] : []),
    'rule',
    square
      ? { name: 'Draw wires curved', glyph: 'curvedWires', act: () => setWireStyle('curved') }
      : { name: 'Draw wires at right angles', glyph: 'squareWires', act: () => setWireStyle('square') },
  ]

  /** On a map's project level, what the right-click menu offers for the
   *  people and shallow software systems drawn there by hand, or for the
   *  board itself: adding one where it was pressed. */
  const drawnItems = (ids: string[], inside: Spot): MenuItem[] => {
    if (!handDrawn || drawing || focus.level !== 'project') return []
    if (ids.length === 0)
      return [
        { name: 'Add a person here', glyph: 'person', act: () => void addHere('person', inside) },
        { name: 'Add a shallow software system here', glyph: 'shallow', act: () => void addHere('shallow software system', inside) },
        'rule',
      ]
    if (!ids.every((id) => drawnIds.has(id))) return []
    return [
      ...(ids.length === 1 ? [{ name: 'Rename', glyph: 'edit' as const, act: () => startEditing(ids[0]!) }] : []),
      {
        name: ids.length > 1 ? `Take these ${ids.length} off the map` : 'Take it off the map',
        glyph: 'bin',
        keys: 'Delete',
        danger: true,
        act: () => {
          handDrawn.onRemove(ids)
          setPickedIds([])
        },
      },
      'rule',
    ]
  }

  /** What the right-click menu offers, for what was under the pointer. */
  const menuItems = (ids: string[], inside: Spot): MenuItem[] => {
    if (!drawing) {
      const hand = drawnItems(ids, inside)
      if (!rearranging || rearranging.frozen) return [...hand, ...lookItems(menu!.screen)]
      const moved = movedHere()
      const mine = ids.filter((id) => moved.includes(id))
      return [
        ...(mine.length
          ? [
              {
                name: mine.length > 1 ? `Put these ${mine.length} back` : 'Put it back where the map had it',
                glyph: 'undo' as const,
                act: () => {
                  rearranging.onForget(mine)
                  setPickedIds([])
                },
              },
            ]
          : []),
        ...(moved.length
          ? [
              {
                name: 'Lay this whole level out again',
                glyph: 'cards' as const,
                act: () => {
                  rearranging.onForget(moved)
                  setPickedIds([])
                },
              },
            ]
          : []),
        ...hand,
        ...(mine.length || moved.length ? (['rule'] as MenuItem[]) : []),
        ...lookItems(menu!.screen),
      ]
    }
    const one = ids.length === 1 ? ids[0]! : ''
    const card = one ? children.find((c) => c.id === one) : undefined
    const pickedWire = one && !card ? shapes.inner.find((x) => x.wire.id === one)?.wire : undefined
    if (ids.length === 0)
      return [
        { name: 'Add a card here…', glyph: 'card', keys: 'Double-click', act: () => setQuick({ screen: menu!.screen, inside, from: '' }) },
        { name: 'Add a note here', glyph: 'note', act: () => noteAt(inside) },
        'rule',
        ...(drawing.canPaste
          ? [{ name: 'Paste here', glyph: 'copy' as const, keys: 'Ctrl+V', act: () => drawing.onPick(drawing.onPaste(inside)) }]
          : []),
        { name: 'Pick everything', glyph: 'pickAll', keys: 'Ctrl+A', act: () => drawing.onPickAll() },
        'rule',
        ...lookItems(menu!.screen).filter((item) => item !== 'rule'),
      ]
    return [
      ...(one ? [{ name: card ? 'Rename' : 'Edit the words', glyph: 'edit' as const, act: () => startEditing(one) }] : []),
      ...(card ? [{ name: 'Say what it is for', act: () => startEditing(one, true) }] : []),
      ...(card && canOpen(card as DrawnCard)
        ? [{ name: 'Draw inside it', glyph: 'inside' as const, act: () => {
            const placedCard = placed.find((p) => p.card.id === one)
            if (placedCard) openCard(placedCard.card, workAt)
          } }]
        : []),
      ...(card?.kind === 'page' ? [{ name: 'Add a mockup', glyph: 'mockup' as const, act: () => drawing.onMockup(one) }] : []),
      ...(pickedWire && drawing.onWireShape
        ? [
            wireShapeOf(pickedWire) === 'square'
              ? { name: 'Draw it curved', glyph: 'curvedWires' as const, keys: 'Tab', act: () => drawing.onWireShape!(one, 'curved') }
              : { name: 'Draw it at right angles', glyph: 'squareWires' as const, keys: 'Tab', act: () => drawing.onWireShape!(one, 'square') },
          ]
        : []),
      ...(pickedWire && wireShapeOf(pickedWire) === 'square' && pickedWire.bends?.length
        ? [{ name: 'Let it find its own way', glyph: 'undo' as const, act: () => drawing.onBend(one, undefined) }]
        : []),
      'rule',
      { name: 'Cut', keys: 'Ctrl+X', act: () => drawing.onCut(ids) },
      { name: 'Copy', glyph: 'copy', keys: 'Ctrl+C', act: () => drawing.onCopy(ids) },
      { name: 'Duplicate', keys: 'Ctrl+D', act: () => drawing.onPick(drawing.onDuplicate(ids)) },
      'rule',
      { name: drawing.removeName ?? (ids.length > 1 ? `Delete these ${ids.length} from sketch` : 'Delete from sketch'), glyph: 'bin', keys: 'Delete', danger: true, act: () => {
        drawing.onRemove(ids)
        drawing.onPick([])
      } },
    ]
  }

  const wireGroup = (list: typeof shapes.inner): ReactElement[] =>
    list.map(({ wire, key, shape, depth }) => {
      const ref = wireRef({ wire, key })
      const picked = Boolean(ref && pickedIds.includes(ref))
      const tone = picked ? 'picked' : lit.has(key) ? 'lit' : wire.state === 'proposed' || wire.state === 'gone' ? wire.state : ''
      return (
      <g
        key={key}
        className={`map-wire map-wire--${wire.kind.replace(/\s+/g, '-')}${
          picked ? ' map-wire--picked' : ''
        }${upClass(workAt - depth)}${wire.state ? ` map-wire--${wire.state}` : ''}${
          lit.has(key) ? ' map-wire--lit' : ''
        }`}
      >
        <path d={shape.d} markerEnd={`url(#map-head${tone ? `-${tone}` : ''})`} />
        {/* Coming into focus, a wire draws itself in from where it starts to
            its arrow, then the light runs along it. */}
        {lit.has(key) && !picked ? <path d={shape.d} pathLength={1} className="map-wire-draw" /> : null}
        {lit.has(key) ? <path d={shape.d} className="map-wire-flow" /> : null}
        {ref && depth === workAt ? (
          <path
            d={shape.d}
            className="map-wire-hit"
            onPointerDown={(event) => {
              event.stopPropagation()
              setQuick(null)
              setPickedIds(event.shiftKey ? [...pickedIds, ref] : [ref])
            }}
            onDoubleClick={(event) => {
              if (!drawing || !wire.id) return
              event.stopPropagation()
              // On a right-angle wire, the line itself is for bending; its
              // sentence is still where its words are written.
              if (shape.route) splitAt(wire.id, shape.route, worldOf(event))
              else startEditing(wire.id)
            }}
          />
        ) : null}
      </g>
      )
    })

  const editingBox = editing ? where.get(editing.id) : undefined
  /** On a shaped card, the words are written where its words go. */
  const editingCard = editing ? placed.find((p) => p.card.id === editing.id)?.card : undefined
  const editingShape = editingCard ? drawnShape(editingCard) : null
  const editingArea = editingShape && editingBox ? textAreaOf(CARD_SHAPES[editingShape].d) : null
  const editingNote = editing ? noteBoxes.find((n) => n.note.id === editing.id) : undefined
  const editingWire = editing ? shapes.inner.find((one) => one.wire.id === editing.id) : undefined
  const pickedWire = drawing && pickedIds.length === 1 ? shapes.inner.find((one) => one.wire.id === pickedIds[0]) : undefined
  const childLevel = levelIn(focus)
  /** Where each open card's name tab sits: scaled so its name stays readable,
   *  and kept inside what can be seen of the board, clear of any panel over
   *  it, below any tab further out kept there too, so a person always sees
   *  what they are inside and has the way back out. A card further out than
   *  the one in hand loses its border once none of its corners is in sight,
   *  rather than crossing the screen as a bare line. */
  const tabsAt = new Map<string, { scale: number; dx: number; dy: number; edgeless: boolean }>()
  {
    const width = frame.current?.clientWidth ?? 0
    const height = frame.current?.clientHeight ?? 0
    const seenBox = { x: coverLeft, y: 0, w: width - coverLeft - coverRight, h: height }
    const taken: Box[] = []
    shown.forEach((level, depth) => {
      if (!level.open) return
      const { card, box } = level.open
      const k = view.k
      const scale = lipScale(card, box, k, band)
      const left = view.x + box.x * k
      const top = view.y + box.y * k
      const tabW = lipWidth(card, band) * scale * k
      const tabH = TAB_HIGH * scale * k
      const room = { w: Math.max(0, box.w * k - tabW), h: Math.max(0, box.h * k - tabH) }
      // A tab leaves its corner only once that corner is out of sight: past
      // the board's edge or under a panel, not merely near it.
      let dx = left < coverLeft ? Math.max(0, Math.min(coverLeft + TAB_EDGE - left, room.w)) : 0
      let dy = top - tabH < 0 ? Math.max(0, Math.min(TAB_EDGE + tabH - top, room.h)) : 0
      // Each tab sits on its own card's corner; the layout leaves room above
      // a card open inside another for its tab to sit below the outer one's.
      // Only where both are kept at the top of the screen, or the board is so
      // far out that the room is too little, does one stack below the other.
      for (const other of taken) {
        if (!overlaps({ x: left + dx, y: top + dy - tabH, w: tabW, h: tabH }, other)) continue
        dy = Math.min(other.y + other.h + 4 + tabH - top, room.h)
      }
      taken.push({ x: left + dx, y: top + dy - tabH, w: tabW, h: tabH })
      const right = left + box.w * k
      const bottom = top + box.h * k
      const corners = [{ x: left, y: top }, { x: right, y: top }, { x: left, y: bottom }, { x: right, y: bottom }]
      const edgeless = workAt - depth - 1 > 0 && width > 0 && !corners.some((at) => inBox(at, seenBox))
      tabsAt.set(card.id, { scale, dx: dx / k, dy: dy / k, edgeless })
    })
  }
  /** Far out, a card mostly out of sight, past the board's edge or under a
   *  panel, drops its name rather than show a cut piece of it. */
  const glimpsed = new Set<string>()
  if (band === 'blocks' && frame.current) {
    const seenFrom = coverLeft
    const seenTo = frame.current.clientWidth - coverRight
    const seenBottom = frame.current.clientHeight
    for (const p of everyCard) {
      const left = view.x + p.box.x * view.k
      const top = view.y + p.box.y * view.k
      const w = p.box.w * view.k
      const h = p.box.h * view.k
      const across = Math.max(0, Math.min(left + w, seenTo) - Math.max(left, seenFrom))
      const down = Math.max(0, Math.min(top + h, seenBottom) - Math.max(top, 0))
      if (w > 0 && h > 0 && (across < w * 0.6 || down < h * 0.6)) glimpsed.add(p.card.id)
    }
  }
  const liftedChoice = lifting ? choices.find((one) => one.key === lifting.kind) : undefined
  const armedChoice = armed ? choices.find((one) => one.key === armed) : undefined

  return (
    <>
      <ToolRail
        tool={annoArmed === 'sticky' ? 'note' : tool}
        sketch={Boolean(drawing)}
        palette={palette}
        shape={annoArmed}
        onShape={armShape}
        canUndo={drawing?.canUndo ?? annotating?.history?.canUndo ?? false}
        canRedo={drawing?.canRedo ?? annotating?.history?.canRedo ?? false}
        onTool={(next) => {
          // A note is a sticky note wherever annotations can be drawn.
          if (next === 'note' && annotating) armShape('sticky')
          else pickTool(next)
        }}
        onPalette={() => openPalette(!palette)}
        onUndo={() => (drawing ? drawing.onUndo() : annotating?.history?.onUndo())}
        onRedo={() => (drawing ? drawing.onRedo() : annotating?.history?.onRedo())}
        onStartSketch={() => onStartSketch?.()}
        annotating={Boolean(annotating && !annotating.frozen)}
        annotations={annoOpen}
        layers={layersOpen}
        onAnnotations={() => openAnnotations(!annoOpen)}
        onLayers={() => setLayersOpen(!layersOpen)}
        keys={keysOpen}
        onKeys={() => setKeysOpen(!keysOpen)}
      />
      {annotating && !annotating.frozen && annoOpen ? (
        <SidePanel key="annotations" name="annotations" start={280}>
        <AnnotationLibrary
          armed={annoArmed}
          onArm={(kind) => {
            setArmed('')
            setTool('pick')
            setAnnoArmed(kind)
          }}
          onClose={() => {
            setAnnoOpen(false)
            setAnnoArmed('')
          }}
        />
        </SidePanel>
      ) : drawing && palette && holdsCards(focus) ? (
        <SidePanel key="cards" name="cards" start={216}>
        <CardPalette
          groups={choicesIn(focus, drawing.cardTypes)}
          canMakeTypes={ownTypesAt(childLevel) && !holdsStores(focus)}
          types={drawing.cardTypes}
          armed={armed}
          onArm={(kind) => {
            setArmed(kind)
            setTool('pick')
          }}
          onLift={(kind, event) => setLifting({ kind, x: event.clientX, y: event.clientY, moved: false })}
          onTypes={drawing.onCardTypes}
          onClose={() => setPalette(false)}
        />
        </SidePanel>
      ) : null}
      <div
        ref={frame}
        className={`map-frame-area map-frame-area--${armed ? 'card' : tool}${space.current ? ' map-frame-area--pan' : ''}${
          moving ? ' map-frame-area--moving' : ''
        }`}
        // The grid is the board's own paper: it moves and zooms with it.
        style={gridOf(view)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          const was = gesture.current
          gesture.current = null
          setLive({})
          together?.onDragging([])
          if (was?.type === 'move') together?.onLetGo(was.ids)
        }}
        onContextMenu={(event) => event.preventDefault()}
        onScroll={(event) => {
          event.currentTarget.scrollLeft = 0
          event.currentTarget.scrollTop = 0
        }}
        onDoubleClick={(event) => {
          if (!drawing || event.target !== event.currentTarget || levelAt(worldOf(event)) !== workAt) return
          setQuick({ screen: screenOf(event), inside: insideOf(worldOf(event)), from: '' })
        }}
        onClickCapture={(event) => {
          if (dragged.current) event.stopPropagation()
          dragged.current = false
        }}
      >
        {annotating && annoArmed ? (
          <div className="map-hint" role="status">
            {shapeOf(annoArmed).line
              ? `${shapeOf(annoArmed).name}: drag from one place to another.`
              : `${shapeOf(annoArmed).name}: click the board, or drag to size it.`}{' '}
            {annotating.layers.length > 1 ? `On ${ready[0].find((l) => l.id === ready[1])?.name ?? 'the first layer'}.` : ''}
            <span className="map-hint-keys">
              <kbd>Esc</kbd> to stop
            </span>
          </div>
        ) : layerSaid ? (
          <div className="map-hint" role="status">
            Drawing on {layerSaid}
          </div>
        ) : null}
        {drawing && !annoArmed && (live.line || tool === 'wire') ? (
          // A wire in hand says how it will be drawn, and how to change that.
          <div className="map-hint" role="status">
            {drawAs === 'square' ? 'At right angles.' : 'Curved.'} {live.line ? 'Let go on a card.' : 'Drag from one card to another.'}
            <span className="map-hint-keys">
              <kbd>Tab</kbd> {drawAs === 'square' ? 'for curved' : 'for right angles'}
              {live.line ? null : (
                <>
                  {' · '}
                  <kbd>Esc</kbd> to stop
                </>
              )}
            </span>
          </div>
        ) : drawing && !annoArmed && (armed || tool === 'note') ? (
          <div className="map-hint" role="status">
            {armed ? `Click to place a ${armedChoice?.kind ?? armed}. Hold Shift to place more.` : 'Click to leave a note.'}
            <span className="map-hint-keys">
              <kbd>Esc</kbd> to stop
            </span>
          </div>
        ) : null}
        {empty && !drawing ? (
          <div className="map-empty">
            {focus.level === 'project'
                ? 'Link a software system to see its map.'
                : focus.setUp
                  ? 'Nothing inside this yet.'
                  : 'Not set up for codegraph yet, so there is nothing to draw inside it.'}
          </div>
        ) : null}
        <div
          className={`map-world${moving ? ' map-world--moving' : ''}${linked.size ? ' map-world--lit' : ''}${
            band === 'near' ? '' : ` map-world--${band}`
          }${hugK ? ' map-world--hugged' : ''}`}
          // The zoom, for names that keep a size a person can read however
          // far out the board is.
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, ['--zoom' as string]: view.k }}
        >
          {/* Open cards first, outermost first, so what is drawn inside each,
              wires included, is on top of its tint. */}
          {shown.map((level, depth) => {
            if (!level.open) return null
            const { card, box } = level.open
            const name = card.name || 'Unnamed'
            const here = depth + 1 === workAt
            const tab = tabsAt.get(card.id)
            return (
              <div
                key={card.id}
                className={`map-card map-card--open ${kindClass(card.kind)}${lookOf(card) ? ` ${lookClass(lookOf(card)!)}` : ''}${here ? ' map-card--here' : ''}${upClass(workAt - depth - 1)}${linked.has(card.id) ? ' map-card--wired' : ''}${live.room?.id === card.id ? ' map-card--resizing' : ''}${tab?.edgeless ? ' map-card--edgeless' : ''}`}
                style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
                data-open={card.id}
              >
                <span
                  className={`map-lip${tab && (tab.dx > 0 || tab.dy > 0) ? ' map-lip--kept' : ''}`}
                  style={tab ? { scale: String(tab.scale), translate: `${tab.dx}px ${tab.dy}px` } : undefined}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    className="map-back"
                    aria-label={`Back out of ${name}`}
                    title="Back out a level (Esc)"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation()
                      closeCard(depth + 1)
                    }}
                    onDoubleClick={(event) => event.stopPropagation()}
                  >
                    <ArrowLeft size={13} />
                  </button>
                  <span className="map-kind-word">{kindWords(card)}</span>
                  <span className="map-name" style={{ marginTop: 0 }}>
                    {name}
                  </span>
                </span>
                {drawing ? null : ports
                  .filter((port) => port.open === card.id)
                  .map((port) => (
                    <span
                      key={port.key}
                      className="map-port"
                      title={port.verb}
                      style={{ left: port.x - box.x, top: port.y - box.y }}
                      onPointerEnter={() => setPortHover(port.key)}
                      onPointerLeave={() => setPortHover((was) => (was === port.key ? '' : was))}
                    />
                  ))}
                {here
                  ? GRIPS.map((grip) => (
                      <span
                        key={grip}
                        className={`map-grip map-grip--${grip}`}
                        aria-hidden
                        onPointerDown={pressGrip(depth + 1, card.id, grip)}
                        onClick={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => event.stopPropagation()}
                      />
                    ))
                  : null}
              </div>
            )
          })}

          <svg className="map-wires" width="1" height="1">
            <defs>
              {/* An arrowhead for each colour a wire is drawn in, so the head
                  always matches its line. */}
              {['', 'lit', 'picked', 'proposed', 'gone'].map((tone) => (
                <marker key={tone} id={tone ? `map-head-${tone}` : 'map-head'} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" className={`map-head${tone ? ` map-head--${tone}` : ''}`} />
                </marker>
              ))}
              <marker id="map-head-live" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" className="map-head-live" />
              </marker>
            </defs>
            {wireGroup(shapes.outer)}
            {/* A wire from outside stops at the open card's border. Where it goes on
                to inside shows only while the card it reaches, or the dot where it
                crosses, is under the pointer or picked: drawn always, several
                wires fanning from one dot only tangle. */}
            {ports.flatMap((port) =>
              port.through
                .filter((one) => portHover === port.key || hover === one.id || pickedIds.includes(one.id))
                .map((one) => (
                  <path
                    key={`${port.key}>${one.id}`}
                    d={one.d}
                    className="map-through"
                    markerEnd={one.into ? 'url(#map-head)' : undefined}
                  />
                )),
            )}
            {wireGroup(shapes.inner)}
            {shapes.joins.map(({ at, depth }) => (
              <circle key={`join:${depth}:${at.x},${at.y}`} cx={at.x} cy={at.y} r={4} className={`map-join${upClass(workAt - depth)}`} />
            ))}
            {live.line ? (
              <path d={drawAs === 'square' ? squareBetween(live.line.from, live.line.to) : curve(live.line.from, live.line.to)} className="map-wire-live" markerEnd="url(#map-head-live)" />
            ) : null}
            {live.guides
              ? [
                  ...live.guides.x.map((x) => (
                    <line key={`x${x}`} x1={x} x2={x} y1={screen.y} y2={screen.y + screen.h} className="map-guide" />
                  )),
                  ...live.guides.y.map((y) => (
                    <line key={`y${y}`} y1={y} y2={y} x1={screen.x} x2={screen.x + screen.w} className="map-guide" />
                  )),
                ]
              : null}
          </svg>

          {annotating
            ? shown.map((level, depth) => (
                <AnnotationLayer
                  key={level.card.id}
                  part="behind"
                  layers={annotating.layers}
                  level={level.card.id}
                  shift={level.shift}
                  cards={annoCardsOf(level)}
                  moved={level.annoBoxes}
                  up={workAt - depth}
                  notDrawn={notDrawn}
                  preview={annoPreview}
                  onPreview={setAnnoPreview}
                  k={view.k}
                  pickedIds={annoPicked.filter((id) => annoLevel.get(id) === level.card.id)}
                  editing={annoEditing}
                  fresh={annoFresh}
                  toWorld={toWorld}
                  onPick={(ids) => {
                    if (annotating.frozen) return
                    if (ids.length) setPickedIds([])
                    setAnnoPicked(together ? ids.filter((id) => !together.heldBy.has(id)) : ids)
                  }}
                  onEdit={(id) => {
                    if (annotating.frozen || (id && together?.heldBy.has(id))) return
                    if (!id) setAnnoFresh('')
                    setAnnoEditing(id)
                  }}
                  onChange={annotating.onChange}
                />
              ))
            : null}

          {/* The cards around the open card that are wired to it stay in view,
              faded by how far out they are, and cannot be touched until a person
              backs out to them. The rest are not drawn at all. */}
          {outside.map((p) => (
            <CardFace
              key={p.card.id}
              placed={p}
              picture={drawing?.mockups[p.card.id] ?? p.card.shot}
              glimpsed={glimpsed.has(p.card.id)}
              opens={canOpen(p.card)}
              picked={false}
              up={workAt - p.depth}
              linked={linked.has(p.card.id) ? 'wired' : undefined}
              passing={passingOf(p.card.id)}
              target={false}
              handles={false}
              drawing={Boolean(drawing)}
              agent={agent && holds(p.card, agent.card) ? agent.words : undefined}
              extra={cardExtra?.(p.card)}
              onOpen={() => undefined}
            />
          ))}

          {placed.map((p) => {
            const picked = (live.picked ?? pickedIds).includes(p.card.id)
            return (
              <CardFace
                key={p.card.id}
                placed={p}
                picture={drawing?.mockups[p.card.id] ?? p.card.shot}
                glimpsed={glimpsed.has(p.card.id)}
                opens={canOpen(p.card)}
                picked={picked}
                up={0}
                linked={focused.has(p.card.id) ? 'self' : linked.has(p.card.id) ? 'wired' : undefined}
                passing={passingOf(p.card.id)}
                onIcon={drawing && restyles(p.card) && !drawing.locked?.includes(p.card.id) ? () => setIconsFor(p.card.id) : undefined}
                onType={drawing && restyles(p.card) && !drawing.locked?.includes(p.card.id) ? () => startTyping(p.card) : undefined}
                target={live.line?.target === p.card.id || live.into === p.card.id}
                handles={Boolean(drawing) && (tool === 'pick' || tool === 'wire') && !armed && (hover === p.card.id || (picked && pickedIds.length === 1)) && !live.moves}
                movable={canMove}
                drawing={Boolean(drawing)}
                agent={agent && holds(p.card, agent.card) ? agent.words : undefined}
              extra={cardExtra?.(p.card)}
                onOpen={() => openCard(p.card, workAt)}
                onPress={canMove ? press(p.card.id) : undefined}
                onHandle={drawing ? pressHandle(p.card.id) : undefined}
                onEdit={(says) => startEditing(p.card.id, says)}
                onAddField={
                  drawing?.onAddField && isStore(p.card.kind) && !drawing.locked?.includes(p.card.id)
                    ? (field) => drawing.onAddField!(p.card.id, field)
                    : undefined
                }
              />
            )
          })}

          {(() => {
            // Says what letting go will do, over the card it would go into, at
            // a size that reads however far out the board is.
            const target = live.into ? placed.find((p) => p.card.id === live.into) : undefined
            return target ? (
              <div className="map-into-hint" style={{ left: target.box.x, top: target.box.y, transform: `scale(${1 / view.k}) translateY(calc(-100% - 8px))` }} role="status">
                Let go to put it inside {target.card.name || 'this card'}
              </div>
            ) : null
          })()}

          {/* A hub is where a wire from outside meets the open card's border.
              A part inside wires to it to say which part the wire really
              reaches, and any number can. Those on cards further out are only
              shown. */}
          {shapes.hubs.map((hub) => {
            const inReach = hub.depth + 1 === workAt
            return (
              <button
                key={hub.id}
                type="button"
                className={`map-hub${hub.into ? ' map-hub--in' : ' map-hub--out'}${upClass(workAt - hub.depth - 1)}${live.line?.target === hub.id ? ' map-hub--target' : ''}${litHubs.has(hub.id) ? ' map-hub--lit' : ''}`}
                style={{ left: hub.at.x, top: hub.at.y }}
                disabled={!inReach}
                aria-label={hub.into ? `Hub: ${hub.name} ${hub.kind} this` : `Hub: this ${hub.kind} ${hub.name}`}
                title={hub.into ? `${hub.name} ${hub.kind} this. Drag to the part it reaches.` : `This ${hub.kind} ${hub.name}. Drag to the part that does.`}
                onPointerDown={inReach ? pressHub(hub.id) : undefined}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
              >
                <span className="map-hub-name">{hub.name}</span>
              </button>
            )
          })}

          {/* Hovering is tracked on the board, not on each card, so a card's
              dots stay while the pointer crosses onto them. Only the level in
              hand answers. */}
          <HoverWatch placed={placed} where={frame} view={view} onHover={setHover} />

          {everyNote.map(({ note, box, depth }) => {
            const picked = (live.picked ?? pickedIds).includes(note.id)
            const here = depth === workAt
            return (
              <div
                key={note.id}
                className={`${picked ? 'map-note map-card--picked' : 'map-note'}${upClass(workAt - depth)}`}
                style={{ left: box.x, top: box.y }}
                role={drawing && here ? 'button' : undefined}
                aria-label={`Note: ${note.text || 'empty'}`}
                onPointerDown={here ? press(note.id) : undefined}
                onDoubleClick={(event) => {
                  event.stopPropagation()
                  if (here) startEditing(note.id)
                }}
                onClick={(event) => event.stopPropagation()}
              >
                {editing?.id === note.id ? null : note.text || <span className="map-more">Empty note</span>}
              </div>
            )
          })}

          {/* Sentences go over the cards, so a wire that passes behind one
              still says what it is for. */}
          {shapes.all.map(({ wire, key, at, small, said, depth, widest }) => {
            const own = depth === workAt
            const spot = at
            const ref = wireRef({ wire, key })
            const picked = Boolean(own && ref && pickedIds.includes(ref))
            return (
              <Sentence
                key={key}
                said={said}
                verb={wire.kind}
                at={spot}
                state={wire.state}
                small={small}
                {...(widest ? { widest } : {})}
                missing={!drawing && !wire.words && wire.kind !== 'leads to' && wire.kind !== 'keeps'}
                unfinished={Boolean(drawing) && !wire.words && wire.kind !== 'leads to' && Boolean(wire.id)}
                picked={picked}
                pickable={Boolean(own && ref)}
                lit={lit.has(key)}
                quiet={!picked && !lit.has(key) && !live.moves?.has(key)}
                up={workAt - depth}
                movable={canMove && own}
                hidden={Boolean(editing && wire.id && editing.id === wire.id)}
                measure={(element) => {
                  if (element) chips.current.set(key, element)
                  else chips.current.delete(key)
                }}
                onPick={pressSaid(key, spot)}
                onEdit={() => wire.id && startEditing(wire.id)}
              />
            )
          })}

          {annotating
            ? shown.map((level, depth) => (
                <AnnotationLayer
                  key={level.card.id}
                  part="front"
                  layers={annotating.layers}
                  level={level.card.id}
                  shift={level.shift}
                  cards={annoCardsOf(level)}
                  moved={level.annoBoxes}
                  up={workAt - depth}
                  notDrawn={notDrawn}
                  preview={annoPreview}
                  onPreview={setAnnoPreview}
                  k={view.k}
                  pickedIds={annoPicked.filter((id) => annoLevel.get(id) === level.card.id)}
                  editing={annoEditing}
                  fresh={annoFresh}
                  toWorld={toWorld}
                  onPick={(ids) => {
                    if (annotating.frozen) return
                    if (ids.length) setPickedIds([])
                    setAnnoPicked(together ? ids.filter((id) => !together.heldBy.has(id)) : ids)
                  }}
                  onEdit={(id) => {
                    if (annotating.frozen || (id && together?.heldBy.has(id))) return
                    if (!id) setAnnoFresh('')
                    setAnnoEditing(id)
                  }}
                  onChange={annotating.onChange}
                />
              ))
            : null}

          {/* The two ends of a picked wire, to drag onto another card, and on a
              right-angle wire the middle of each piece, to drag it across. */}
          {pickedWire && pickedWire.wire.id ? (
            <svg className="map-wires map-wires--ends" width="1" height="1">
              {pickedWire.shape.route?.slice(1).flatMap((q, i) => {
                const route = pickedWire.shape.route!
                const p = route[i]!
                const length = Math.hypot(q.x - p.x, q.y - p.y)
                if (length < 20) return []
                const across = p.y === q.y
                // Each handle keeps out from under the wire's sentence: along
                // its piece to the nearest spot clear of it, if there is one.
                const size = sizes[pickedWire.key] ?? { w: sentenceWidth(pickedWire.wire), h: 24 }
                const said = { x: pickedWire.at.x - size.w / 2 - 6, y: pickedWire.at.y - size.h / 2 - 6, w: size.w + 12, h: size.h + 12 }
                const handleAt = (t: number): Spot => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
                const clearOf = (t: number): boolean => {
                  const at = handleAt(t)
                  return length * Math.min(t, 1 - t) >= 10 && !overlaps({ x: at.x - 7, y: at.y - 7, w: 14, h: 14 }, said)
                }
                // Or just past either end of the sentence, the nearer the middle the better.
                const pastSaid = (across
                  ? [said.x - 8, said.x + said.w + 8].map((x) => (x - p.x) / (q.x - p.x))
                  : [said.y - 8, said.y + said.h + 8].map((y) => (y - p.y) / (q.y - p.y))
                ).sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5))
                const mid = handleAt([0.5, 0.35, 0.65, 0.22, 0.78, ...pastSaid].find((t) => t > 0 && t < 1 && clearOf(t)) ?? 0.5)
                return [
                  <rect
                    key={i}
                    x={mid.x - (across ? 7 : 4)}
                    y={mid.y - (across ? 4 : 7)}
                    width={across ? 14 : 8}
                    height={across ? 8 : 14}
                    rx={2}
                    className={`map-wire-piece map-wire-piece--${across ? 'across' : 'down'}`}
                    aria-label={takePieceOut(route, i, endRoom(pickedWire.wire, route)) ? 'Move this piece of the wire; double-click to take it out' : 'Move this piece of the wire'}
                    onPointerDown={pressPiece(pickedWire.wire.id!, pickedWire.key, route, i)}
                    onDoubleClick={(event) => {
                      event.stopPropagation()
                      takeOut(pickedWire.wire, route, i)
                    }}
                  >
                    <title>{takePieceOut(route, i, endRoom(pickedWire.wire, route)) ? 'Drag to move it; double-click to take this turn out' : 'Drag to move it'}</title>
                  </rect>,
                ]
              })}
              <circle
                cx={pickedWire.shape.tail.x}
                cy={pickedWire.shape.tail.y}
                r={6}
                className="map-wire-end"
                onPointerDown={pressEnd(pickedWire.wire.id, 'from', pickedWire.wire.to)}
              />
              <circle
                cx={pickedWire.shape.head.x}
                cy={pickedWire.shape.head.y}
                r={6}
                className="map-wire-end"
                onPointerDown={pressEnd(pickedWire.wire.id, 'to', pickedWire.wire.from)}
              />
            </svg>
          ) : null}

          {editing && (drawing || handDrawn) ? (
            editingNote ? (
              <textarea
                ref={focusQuietly}
                className="map-edit map-edit--note"
                aria-label="Note"
                style={{ left: editingNote.box.x, top: editingNote.box.y }}
                value={editing.text}
                placeholder="Write a note"
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                onBlur={(event) => {
                  if (Date.now() - (editing.since ?? 0) < 250) {
                    const box = event.currentTarget
                    setTimeout(() => box.focus({ preventScroll: true }), 0)
                    return
                  }
                  finishEditing(true)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) finishEditing(true)
                }}
              />
            ) : editingWire ? (
              <input
                ref={focusQuietly}
                className="map-edit map-edit--wire"
                aria-label="What the wire is for"
                style={{ left: editingWire.at.x, top: editingWire.at.y }}
                value={editing.text}
                placeholder="what it is for, e.g. saves the note"
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                onBlur={(event) => {
                  if (Date.now() - (editing.since ?? 0) < 250) {
                    const box = event.currentTarget
                    setTimeout(() => box.focus({ preventScroll: true }), 0)
                    return
                  }
                  finishEditing(true)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Enter') finishEditing(true)
                  if (event.key === 'Escape') finishEditing(false)
                }}
              />
            ) : editingBox && editing.type ? (
              <input
                ref={focusQuietly}
                className="map-edit map-edit--type"
                aria-label="Type name"
                style={
                  editingArea
                    ? { left: editingBox.x + editingArea.x * editingBox.w, top: editingBox.y + editingArea.y * editingBox.h, width: editingArea.w * editingBox.w }
                    : { left: editingBox.x + 44, top: editingBox.y + 10, width: editingBox.w - 60 }
                }
                value={editing.text}
                placeholder="What type is it?"
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                onBlur={(event) => {
                  if (Date.now() - (editing.since ?? 0) < 250) {
                    const box = event.currentTarget
                    setTimeout(() => box.focus({ preventScroll: true }), 0)
                    return
                  }
                  finishEditing(true)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    finishEditing(true)
                  }
                  if (event.key === 'Escape') finishEditing(false)
                }}
              />
            ) : editingBox && editing.says ? (
              <textarea
                ref={focusQuietly}
                className="map-edit map-edit--says"
                aria-label="What it is for"
                style={
                  editingArea
                    ? { left: editingBox.x + editingArea.x * editingBox.w, top: editingBox.y + editingArea.y * editingBox.h + 44, width: editingArea.w * editingBox.w }
                    : { left: editingBox.x + 12, top: editingBox.y + 62, width: editingBox.w - 24 }
                }
                rows={2}
                value={editing.text}
                placeholder="What it is for, in one line"
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                onBlur={(event) => {
                  if (Date.now() - (editing.since ?? 0) < 250) {
                    const box = event.currentTarget
                    setTimeout(() => box.focus({ preventScroll: true }), 0)
                    return
                  }
                  finishEditing(true)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Tab' && event.shiftKey) {
                    event.preventDefault()
                    const id = editing.id
                    finishEditing(true)
                    setTimeout(() => startEditing(id), 0)
                    return
                  }
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    finishEditing(true)
                  }
                  if (event.key === 'Escape') finishEditing(false)
                }}
              />
            ) : editingBox ? (
              <input
                className={`map-edit map-edit--name${isFrame(placed.find((p) => p.card.id === editing.id)?.card ?? root) ? ' map-edit--frame' : ''}`}
                aria-label="Card name"
                ref={focusQuietly}
                style={
                  editingArea
                    ? { left: editingBox.x + editingArea.x * editingBox.w, top: editingBox.y + editingArea.y * editingBox.h + 20, width: editingArea.w * editingBox.w }
                    : {
                        left: editingBox.x + 12,
                        top: isFrame(placed.find((p) => p.card.id === editing.id)?.card ?? root)
                          ? editingBox.y + editingBox.h - 34
                          : editingBox.y + 34,
                        width: editingBox.w - 24,
                      }
                }
                value={editing.text}
                placeholder="Name it"
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                onBlur={(event) => {
                  if (Date.now() - (editing.since ?? 0) < 250) {
                    const box = event.currentTarget
                    setTimeout(() => box.focus({ preventScroll: true }), 0)
                    return
                  }
                  finishEditing(true)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Tab' && !event.shiftKey) {
                    // Tab goes on to say what it is for, without the mouse.
                    event.preventDefault()
                    const id = editing.id
                    finishEditing(true)
                    setTimeout(() => startEditing(id, true), 0)
                    return
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    finishEditing(true)
                  }
                  if (event.key === 'Escape') finishEditing(false)
                }}
              />
            ) : null
          ) : null}

          {pins ? (
            <div className="map-pins" style={{ left: pins.at.x + pins.at.w + 16, top: pins.at.y }}>
              <div className="map-pins-head">What reaches {pins.name}</div>
              {pins.rows.map((row) => (
                <div key={`${row.from}>${row.kind}`} className="map-pins-row map-pins-row--said">
                  {sentenceOf(nameOf.get(row.from) ?? row.from, row.kind, pins.name, row.words).map((part, i) => (
                    <span key={i} className={`map-said-${part.role}`}>
                      {part.text}
                    </span>
                  ))}
                </div>
              ))}
              {pins.more > 0 ? <div className="map-pins-row map-more">… {pins.more} more</div> : null}
            </div>
          ) : null}

          {together ? (
            <TogetherLayer
              others={together.others}
              heldBy={together.heldBy}
              focusId={focus.id}
              shift={shift}
              k={view.k}
              placed={placed}
              contains={(cardId, inside) => {
                const holds = (card: DrawnCard): boolean => card.id === inside || card.children.some(holds)
                const card = placed.find((p) => p.card.id === cardId)?.card
                return card ? holds(card) : false
              }}
              boxOf={(id) => where.get(id) ?? drawnHere.find((d) => d.a.id === id)?.box}
              onGo={together.onGo}
            />
          ) : null}

          {live.marquee ? (
            <div
              className={gesture.current?.type === 'pick' ? 'map-marquee map-marquee--pick' : 'map-marquee'}
              style={{ left: live.marquee.x, top: live.marquee.y, width: live.marquee.w, height: live.marquee.h }}
            />
          ) : null}
        </div>

        {annotating && annoArmed ? (
          <AnnotationPlacer
            kind={annoArmed}
            layers={ready[0]}
            layerId={ready[1]}
            level={focus.id}
            shift={shift}
            cards={annoCards}
            toWorld={toWorld}
            k={view.k}
            transform={`translate(${view.x}px, ${view.y}px) scale(${view.k})`}
            onPlaced={(next, id, keepGoing) => {
              annotating.onChange(next)
              setActiveLayer(layerOf(next, id)?.id ?? '')
              setPickedIds([])
              setAnnoPicked([id])
              if (!keepGoing) setAnnoArmed('')
              setAnnoFresh(id)
              if (['text', 'sticky', 'callout', 'rect', 'diamond', 'terminator', 'list', 'code', 'frame', 'lane', 'column', 'wire'].includes(annoArmed) && !keepGoing)
                setTimeout(() => setAnnoEditing(id), 0)
            }}
          />
        ) : null}

        {annotating && annoArmed ? (
          <div className="map-hint" role="status">
            Click to put it down, or drag to size it. Hold Shift to put down more.
            <span className="map-hint-keys">
              <kbd>Esc</kbd> to stop
            </span>
          </div>
        ) : null}

        {annotating && !annotating.frozen && annoPicked.length && !annoEditing ? (() => {
          // The level the picked annotations are on, which may be out around the open card.
          const barLevel = shown.find((level) => level.card.id === annoLevel.get(annoPicked[0]!)) ?? working
          const onBar = drawnOn(annotating.layers, barLevel.card.id, barLevel.shift, annoCardsOf(barLevel), barLevel.annoBoxes).filter((d) => annoPicked.includes(d.a.id))
          if (!onBar.length) return null
          const top = Math.min(...onBar.map((d) => d.box.y))
          const left = Math.min(...onBar.map((d) => d.box.x))
          const right = Math.max(...onBar.map((d) => d.box.x + d.box.w))
          const at = { x: view.x + ((left + right) / 2) * view.k, y: view.y + top * view.k - 12 }
          return (
            <AnnotationBar
              at={at}
              picked={onBar}
              layers={annotating.layers}
              onChange={(next) => annotating.onChange(next)}
              onPicked={setAnnoPicked}
              onLayers={() => setLayersOpen(true)}
            />
          )
        })() : null}

        {annotating && layersOpen ? (
          <LayersPanel
            wires={wireStyle}
            onWires={setWireStyle}
            layers={annotating.layers}
            active={layerFor(annotating.layers)[1]}
            onActive={setActiveLayer}
            onToggle={(id) => {
              const layer = annotating.layers.find((l) => l.id === id)
              if (layer) annotating.onChange(changeLayer(annotating.layers, id, { shown: !layer.shown }))
              setAnnoPicked([])
            }}
            onSnaps={(id) => {
              const layer = annotating.layers.find((l) => l.id === id)
              if (layer) annotating.onChange(changeLayer(annotating.layers, id, { snaps: !layer.snaps }))
            }}
            onRename={(id, name) => annotating.onChange(changeLayer(annotating.layers, id, { name }), `layer:${id}`)}
            onAdd={() => {
              const [next, id] = addLayer(annotating.layers, `Layer ${annotating.layers.length + 1}`)
              annotating.onChange(next)
              setActiveLayer(id)
            }}
            onRemove={(id) => {
              annotating.onChange(removeLayer(annotating.layers, id))
              setAnnoPicked([])
            }}
            onClose={() => setLayersOpen(false)}
          />
        ) : null}

        {keysOpen ? <KeyList onClose={() => setKeysOpen(false)} /> : null}

        {picking && !(storeFor && pickedIds.length === 1 && pickedIds[0] === storeFor) ? (
          <ContextBar
            key={pickedIds.join(',')}
            picking={picking.what}
            below={view.y + picking.box.y * view.k < 56}
            at={{
              x: Math.max(160, Math.min(view.x + (picking.box.x + picking.box.w / 2) * view.k, (frame.current?.clientWidth ?? 0) - 160)),
              y:
                view.y + picking.box.y * view.k < 56
                  ? view.y + (picking.box.y + picking.box.h) * view.k + 12
                  : view.y + picking.box.y * view.k - 12,
            }}
            choices={choices}
            onKind={(id, kind, look) => drawing?.onKind(id, kind, look)}
            onLook={(id, look) => drawing?.onLook(id, look)}
            onEdit={(id) => startEditing(id)}
            onOpen={(id) => {
              const card = placed.find((p) => p.card.id === id)
              if (card) openCard(card.card, workAt)
            }}
            onMockup={(id) => drawing?.onMockup(id)}
            onStore={(id) => setStoreFor(storeFor === id ? '' : id)}
            onAlign={(ids, how) => drawing?.onAlign(ids, how)}
            {...(drawing?.onWireShape ? { onShape: (id: string, shape: WireStyle) => drawing.onWireShape!(id, shape) } : {})}
            locked={pickedIds.length === 1 && Boolean(drawing?.locked?.includes(pickedIds[0]!))}
            removeName={drawing?.removeName}
            onRemove={(ids) => {
              drawing?.onRemove(ids)
              setPickedIds([])
            }}
          />
        ) : null}

        {/* While a store's design is open beside it, it stands in for the bar. */}
        {storeFor && drawing?.storeEditor && pickedIds.length === 1 && pickedIds[0] === storeFor && where.get(storeFor) ? (() => {
          const box = where.get(storeFor)!
          const width = frame.current?.clientWidth ?? 0
          const height = frame.current?.clientHeight ?? 0
          const right = view.x + (box.x + box.w) * view.k + 12
          // Beside the card, on whichever side has room for it, and level with
          // its top unless that leaves too little of the board below to work in.
          const left = right + STORE_EDITOR_WIDTH < width - coverRight ? right : Math.max(8 + coverLeft, view.x + box.x * view.k - STORE_EDITOR_WIDTH - 12)
          const top = Math.max(8, Math.min(view.y + box.y * view.k, height - Math.min(STORE_EDITOR_ROOM, height - 16) - 8))
          return (
            <div
              className="map-store-pop"
              style={{ left, top, width: STORE_EDITOR_WIDTH, maxHeight: Math.max(160, height - top - 8) }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              onWheel={(event) => event.stopPropagation()}
            >
              {drawing.storeEditor(storeFor, () => setStoreFor(''))}
            </div>
          )
        })() : null}

        {iconsFor && drawing && where.get(iconsFor) ? (() => {
          const box = where.get(iconsFor)!
          const card = children.find((c) => c.id === iconsFor)
          if (!card) return null
          const look = lookOf(card) ?? BLANK_LOOK
          return (
            <div
              className="map-look-pop"
              role="radiogroup"
              aria-label="Icon"
              style={{ left: Math.max(8, view.x + box.x * view.k), top: view.y + (box.y + 38) * view.k }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
            >
              <IconPick
                icon={look.icon}
                onPick={(icon) => {
                  drawing.onLook(iconsFor, { ...look, icon })
                  setIconsFor('')
                }}
              />
            </div>
          )
        })() : null}

        {menu ? (
          <CanvasMenu
            at={menu.screen}
            onClose={() => setMenu(null)}
            items={menuItems(menu.ids, menu.inside)}
          />
        ) : null}

        {quick && drawing ? (
          <QuickAdd
            choices={choices}
            at={quick.screen}
            wired={Boolean(quick.from)}
            onPick={(kind) => {
              placeAt(quick.inside, kind, quick.from)
              setQuick(null)
            }}
            onNote={() => {
              noteAt(quick.inside)
              setQuick(null)
            }}
            onClose={() => setQuick(null)}
          />
        ) : null}

        <ZoomBar
          scale={view.k}
          atTop={trail.length < 2}
          {...(trail.length >= 2 ? { parent: trail[trail.length - 2]!.name } : {})}
          onIn={() => zoomBy(1.25)}
          onOut={() => zoomBy(0.8)}
          onFit={fit}
          onScale={(k) => zoomTo(k)}
          onUp={backOut}
        />
        <Overview
          of={focus.name || 'This level'}
          placed={[...everyCard.filter((p) => !notDrawn.has(p.card.id)), ...shown.flatMap((level) => (level.open ? [level.open] : []))]}
          view={screen}
          shut={shutOverview}
          onToggle={() => setShutOverview(!shutOverview)}
          onGo={(at) => {
            const el = frame.current!
            setView((v) => ({ ...v, x: el.clientWidth / 2 - at.x * v.k, y: el.clientHeight / 2 - at.y * v.k }))
          }}
        />
      </div>

      {lifting && lifting.moved ? (
        <div className={`map-lifted ${kindClass(liftedChoice?.kind ?? lifting.kind)}${liftedChoice?.look ? ` ${lookClass(liftedChoice.look)}` : ''}`} style={{ left: lifting.x, top: lifting.y }}>
          {liftedChoice?.look ? <LookGlyph icon={liftedChoice.look.icon} size={14} /> : <KindGlyph kind={lifting.kind} size={14} />}
          <span>{liftedChoice?.kind ?? lifting.kind}</span>
        </div>
      ) : null}
    </>
  )
}

/** Puts the caret in a box that has just appeared, without scrolling the
 *  board to show it: the board is placed by its own view, never by scroll. */
const focusQuietly = (element: HTMLInputElement | HTMLTextAreaElement | null): void => {
  if (!element || element === document.activeElement) return
  element.focus({ preventScroll: true })
  const end = element.value.length
  element.setSelectionRange(end, end)
}

/** Works out which card the pointer is over from where it is on the board,
 *  so the dots a wire is drawn from do not vanish as the pointer moves onto
 *  them, half outside the card. */
const HoverWatch = ({
  placed,
  where,
  view,
  onHover,
}: {
  placed: Placed[]
  where: RefObject<HTMLDivElement>
  view: View
  onHover: (id: string) => void
}) => {
  useEffect(() => {
    const el = where.current
    if (!el) return
    const REACH = 14
    const watch = (event: globalThis.PointerEvent): void => {
      const rect = el.getBoundingClientRect()
      const at = { x: (event.clientX - rect.left - view.x) / view.k, y: (event.clientY - rect.top - view.y) / view.k }
      const reach = REACH / view.k
      const over = placed.find((p) =>
        inBox(at, { x: p.box.x - reach, y: p.box.y - reach, w: p.box.w + reach * 2, h: p.box.h + reach * 2 }),
      )
      onHover(over?.card.id ?? '')
    }
    const leave = (): void => onHover('')
    el.addEventListener('pointermove', watch)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', watch)
      el.removeEventListener('pointerleave', leave)
    }
  }, [placed, where, view, onHover])
  return null
}
