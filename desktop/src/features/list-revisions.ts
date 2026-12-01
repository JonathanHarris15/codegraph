// codegraph: feature list-revisions uses sync
import { listRevisions as listed, type Revision } from '../modules/sync/index.js' // codegraph: wire reads the project's history

export type { Revision } from '../modules/sync/index.js'

/** A project's history, newest first: who changed what, and when. */
export const listRevisions = async (projectId: string): Promise<Revision[]> => listed(projectId)
