// codegraph: feature show-agents uses agents
import { agentsInSketches, type AgentInSketch } from '../modules/agents/index.js' // codegraph: wire finds agents at work on sketches

export type { AgentInSketch } from '../modules/agents/index.js'

/** The agents at work on sketches in one library lately, and where, so the
 *  window can draw their cursors and say where they are drawing. */
export const showAgents = async (library: string): Promise<AgentInSketch[]> => agentsInSketches(library)
