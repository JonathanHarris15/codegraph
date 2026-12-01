// codegraph: feature list-folders uses sketches
import { listFolders as kept, SHARED_WITH_ME, tidyFolders, type SketchFolder } from '../modules/sketches/index.js' // codegraph: wire lists the library's folders

export type { SketchFolder } from '../modules/sketches/index.js'

/** The folders of a sketch library, by name. What others shared has none here. */
export const listFolders = async (library: string): Promise<SketchFolder[]> => (library === SHARED_WITH_ME ? [] : tidyFolders(kept(library)))
