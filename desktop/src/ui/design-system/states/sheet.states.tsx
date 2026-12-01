// codegraph: states Sheet
import { Button, Field, Sheet } from '../kit.js'

export const titled = () => (
  <Sheet title="New project" onClose={() => undefined}>
    <Field label="What is it called?" value="" placeholder="Mosaic Manager" onChange={() => undefined} />
    <div className="ds-sheet-actions">
      <Button look="bare" onClick={() => undefined}>
        Cancel
      </Button>
      <Button look="loud" disabled onClick={() => undefined}>
        Make it
      </Button>
    </div>
  </Sheet>
)
export const wide = () => (
  <Sheet title="Your agent" onClose={() => undefined} wide>
    <p>Claude Code is connected on this computer, and knows the map of every codebase in this project.</p>
  </Sheet>
)
export const untitled = () => (
  <Sheet>
    <p>A sheet with no title has no head and no close button.</p>
  </Sheet>
)
