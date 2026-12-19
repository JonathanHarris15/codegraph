// codegraph: module sketches-repo
// codegraph: front door keepInSketchesRepo
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { makeRepo, repoExists, savedToken, whoAmI } from '../github/index.js' // codegraph: wire makes the member's loose sketches repo on GitHub
import { cloneWorkingCopy, commitFiles, projectRepoFolder, pushRepo, startRepo, tracksGithubCopy } from '../repo/index.js' // codegraph: wire makes, fills and pushes its working copy
import type { Sketch } from '../sketches/index.js' // codegraph: wire names the sketch kept there

/** The name of each member's loose sketches repo, in their own account (ADR 0050). */
const SKETCHES_REPO = 'codegraph-sketches'

/** The folder this computer keeps the loose sketches repo's working copy in,
 *  beside the project repos'. No project's id is ever this. */
const HERE = 'loose-sketches'

const fileOf = (sketch: Sketch): Record<string, string> => ({ [`sketches/${sketch.id}.json`]: `${JSON.stringify(sketch, null, 2)}\n` })

/** Keeps a loose sketch the member has just made in their loose sketches repo
 *  (ADR 0050): private, in their own account, laid out as a project repo is but
 *  not marked as one, so it is never listed as a project. The first time it is
 *  made, with the sketch in its first commit; made already from another
 *  computer, it is cloned here and the sketch committed into it. Signed out,
 *  nothing is made and the sketch stays on this computer. Changes after that
 *  are working alone's to make (CG-15). One at a time, in the order asked, so
 *  two sketches kept at once never make the repo twice. Never throws: the
 *  sketch is kept here whatever GitHub says. */
export const keepInSketchesRepo = (sketch: Sketch): Promise<void> => {
  queue = queue.then(() => keep(sketch))
  return queue
}

let queue: Promise<void> = Promise.resolve()

const keep = async (sketch: Sketch): Promise<void> => {
  const token = savedToken()
  const path = projectRepoFolder(HERE)
  if (!token || !path) return
  try {
    const remote = `${await whoAmI(token)}/${SKETCHES_REPO}`
    if (existsSync(join(path, '.git'))) {
      // Made before, but its first push never got there: try it again.
      if (!(await tracksGithubCopy(path))) await pushRepo(path, remote, token)
      return
    }
    if (await repoExists(token, remote)) {
      if ((await cloneWorkingCopy(remote, path, token)) !== 'open') return
      if (await commitFiles(path, fileOf(sketch), `Keep ${sketch.name}`)) await pushRepo(path, remote, token)
      return
    }
    await makeRepo(token, { name: SKETCHES_REPO })
    if (await startRepo(path, { files: fileOf(sketch), message: `Keep ${sketch.name}` })) await pushRepo(path, remote, token)
  } catch {
    // GitHub refused or could not be reached; the sketch is still kept here.
  }
}
