// codegraph: feature watch-sketches uses agents, sketches, machine
import { dirname } from 'node:path'
import { agentCursorsFolder } from '../modules/agents/index.js' // codegraph: wire finds where agents' cursors are kept
import { madeFolder, watchFolders } from '../modules/machine/index.js' // codegraph: wire watches the folders for changes
import { sketchesFolder } from '../modules/sketches/index.js' // codegraph: wire finds where the sketches are kept

/** How soon a change is told: a cursor moving is worth showing at once. */
const QUIET_MS = 40

/** Tells the window when a library's sketches change on this computer, as when
 *  an agent draws on one, or an agent moves its cursor. Hands back how to stop. */
export const watchSketches = (library: string, onChange: () => void): (() => void) => {
  const presence = madeFolder(agentCursorsFolder())
  const sketches = madeFolder(dirname(sketchesFolder(library, 'any')))
  return watchFolders([presence, sketches], onChange, QUIET_MS)
}
