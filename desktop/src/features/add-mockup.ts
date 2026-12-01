// codegraph: feature add-mockup uses sketches, machine, members, projects
import { iMay } from '../modules/members/index.js' // codegraph: wire checks the member may draw
import { findProject } from '../modules/projects/index.js' // codegraph: wire finds the project
import { askForPicture } from '../modules/machine/index.js' // codegraph: wire asks the person for a picture
import { keepMockup, mockupUrl } from '../modules/sketches/index.js' // codegraph: wire keeps the mockup with the sketch

export type MockupAdded = { ok: boolean; name: string; url: string }

/** A person picks a picture of how a page should look, and it is kept with
 *  the sketch. The page puts its name on the card; nothing else changes. */
export const addMockup = async (projectId: string, sketchId: string, cardId: string): Promise<MockupAdded> => {
  const project = findProject(projectId)
  if (project && !iMay(project, 'draw')) return { ok: false, name: '', url: '' }
  const picture = await askForPicture()
  if (!picture) return { ok: false, name: '', url: '' }
  const name = keepMockup(projectId, sketchId, cardId, picture)
  return { ok: true, name, url: mockupUrl(projectId, sketchId, name) }
}
