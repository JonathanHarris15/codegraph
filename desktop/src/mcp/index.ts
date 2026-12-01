// codegraph: tooling
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { useFolder as useAgentsFolder } from '../modules/agents/index.js'
import { useFolder as useAnnotationsFolder } from '../modules/annotations/index.js'
import { useFolder as useCardTypesFolder } from '../modules/card-types/index.js'
import { useFolder as useInstructionsFolder } from '../modules/instructions/index.js'
import { dataFolder, skillsVersion, versionIn } from '../modules/machine/index.js'
import { useFolder as useMembersFolder } from '../modules/members/index.js'
import { useFolder as useProjectsFolder } from '../modules/projects/index.js'
import { useFolder as useSketchesFolder } from '../modules/sketches/index.js'
import { useFolder as useSyncFolder } from '../modules/sync/index.js'
import { run } from './tools.js'

// Starts the codegraph MCP: points each module at codegraph's files, works out
// which versions are running, then hands over to the tools in tools.ts, which
// are the trigger. Nothing here decides anything.

// Projects and their sketches live where the app keeps them.
useProjectsFolder(dataFolder())
useSketchesFolder(dataFolder())
useAgentsFolder(dataFolder())
useAnnotationsFolder(dataFolder())
useCardTypesFolder(dataFolder())
useInstructionsFolder(dataFolder())
// Who is signed in decides who may draw; a sketch drawn is owed to the online
// copy, which the app sends when it is next open.
useMembersFolder(dataFolder())
useSyncFolder(dataFolder())

// This MCP is the app's own: its version is the app's, from the package.json
// two folders up from out/main/mcp.js. The plugin's launcher says which
// version of the skills started it (ADR 0037).
const versions = {
  app: versionIn(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')),
  skills: skillsVersion(),
}

await run(versions)
