// codegraph: feature open-sketch uses sketches
import { mockupUrl, readSketch, wireStores, withNotesAsAnnotations, type Sketch, type SketchCard } from '../modules/sketches/index.js' // codegraph: wire reads the sketch and its mockups

export type SketchOpened = {
  sketch: Sketch
  /** Each mockup, by the card it is on, ready for the page to show. */
  mockups: Record<string, string>
}

/** One sketch, with its mockups, for the canvas to draw and edit. */
export const openSketch = async (projectId: string, sketchId: string): Promise<SketchOpened | null> => {
  const kept = readSketch(projectId, sketchId)
  if (!kept) return null
  const noted = withNotesAsAnnotations(kept)
  // A sketch drawn before every field was wired to its store gets its wires
  // the moment it is opened.
  const sketch = { ...noted, root: wireStores(noted.root) }
  const mockups: Record<string, string> = {}
  const walk = (card: SketchCard): void => {
    const url = mockupUrl(projectId, sketchId, card.mockup)
    if (url) mockups[card.id] = url
    card.children.forEach(walk)
  }
  walk(sketch.root)
  return { sketch, mockups }
}
