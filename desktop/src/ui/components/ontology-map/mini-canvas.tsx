// codegraph: page canvas
// A small canvas of its own, inside a pane: drafting paper that is dragged to
// pan and scrolled or pinched to zoom, round whatever is drawn on it. It fits
// what is drawn when it opens, at a size its words can be read, and again
// whenever its pane changes size, until the person moves it themselves; Fit
// shows the whole of it.
import { Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'

type Bounds = { x: number; y: number; w: number; h: number }
type View = { x: number; y: number; k: number }

const SMALLEST = 0.15
const BIGGEST = 3
/** How far a press must move before it pans, so a click still clicks. */
const NUDGE = 3
const GRID = 24
/** The smallest a drawing opens at, so its words can be read. */
const READABLE = 0.5

const clamp = (k: number): number => Math.min(BIGGEST, Math.max(SMALLEST, k))

export const MiniCanvas = ({ bounds, label, children }: { bounds: Bounds; label: string; children: ReactNode }) => {
  const host = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const moved = useRef(false)
  const grid = `mc-grid-${useId().replace(/:/g, '')}`

  /** The whole drawing in view; or, opening, never so small it cannot be
   *  read, with its top in view when the whole of it will not fit. */
  const fitted = useCallback(
    (w: number, h: number, readable = false): View => {
      const whole = clamp(Math.min(w / bounds.w, h / bounds.h) * 0.94)
      const k = readable ? Math.max(whole, READABLE) : whole
      const y = bounds.h * k > h ? 16 - bounds.y * k : (h - bounds.h * k) / 2 - bounds.y * k
      return { k, x: (w - bounds.w * k) / 2 - bounds.x * k, y }
    },
    [bounds.x, bounds.y, bounds.w, bounds.h],
  )
  const fit = (): void => {
    moved.current = false
    setView(fitted(size.w, size.h))
  }

  // Keep fitting what is drawn as the pane and the drawing change, until the person takes over.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (size.w && size.h && !moved.current) setView(fitted(size.w, size.h, true))
  }, [size.w, size.h, fitted])

  /** Zooms by a factor, keeping the point under (mx, my) where it is. */
  const zoom = (by: number, mx = size.w / 2, my = size.h / 2): void => {
    moved.current = true
    setView((v) => {
      const k = clamp(v.k * by)
      return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k }
    })
  }

  // A wheel or a pinch zooms round the pointer; the page itself does not scroll.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const wheel = (e: WheelEvent): void => {
      e.preventDefault()
      const box = el.getBoundingClientRect()
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - box.left, e.clientY - box.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h])

  const press = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0) return
    const svg = e.currentTarget
    const start = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
    let panning = false
    const move = (m: PointerEvent): void => {
      if (!panning && Math.hypot(m.clientX - start.x, m.clientY - start.y) < NUDGE) return
      if (!panning) {
        // Only once it moves does the canvas hold the pointer, so a click on what is drawn still lands.
        panning = true
        moved.current = true
        svg.setPointerCapture(e.pointerId)
        svg.classList.add('mc-svg--panning')
      }
      setView((v) => ({ ...v, x: start.vx + m.clientX - start.x, y: start.vy + m.clientY - start.y }))
    }
    const up = (): void => {
      svg.removeEventListener('pointermove', move)
      svg.removeEventListener('pointerup', up)
      svg.removeEventListener('pointercancel', up)
      svg.classList.remove('mc-svg--panning')
      if (panning) svg.releasePointerCapture(e.pointerId)
    }
    svg.addEventListener('pointermove', move)
    svg.addEventListener('pointerup', up)
    svg.addEventListener('pointercancel', up)
  }

  return (
    <div ref={host} className="mc">
      <svg className="mc-svg" role="group" aria-label={label} onPointerDown={press}>
        <defs>
          <pattern id={grid} width={GRID} height={GRID} patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <path d={`M${GRID} 0H0V${GRID}`} className="mc-grid-line" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${grid})`} />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>{children}</g>
      </svg>
      <div className="mc-tools" role="group" aria-label={`Zoom ${label}`}>
        <button type="button" className="mc-tool" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>
          <Minus size={13} />
        </button>
        <span className="mc-zoom">{Math.round(view.k * 100)}%</span>
        <button type="button" className="mc-tool" aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus size={13} />
        </button>
        <button type="button" className="mc-tool" aria-label="Fit" title="Fit" onClick={fit}>
          <Maximize size={13} />
        </button>
      </div>
    </div>
  )
}
