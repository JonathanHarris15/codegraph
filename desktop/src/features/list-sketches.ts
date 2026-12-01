// codegraph: feature list-sketches uses sketches
import { listSketches as kept, type Sketch } from '../modules/sketches/index.js' // codegraph: wire lists the project's sketches

export type SketchListed = Pick<Sketch, 'id' | 'name' | 'createdAt' | 'updatedAt' | 'from' | 'folderId'>

/** A project's sketch library, the latest changed first. */
export const listSketches = async (projectId: string): Promise<SketchListed[]> => kept(projectId)
