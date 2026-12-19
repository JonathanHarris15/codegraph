// codegraph: module repo
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** One file at the top of a working copy, as it stands on disk; null when
 *  there is none. */
export const readWorkingFile = (path: string, name: string): string | null => {
  const file = join(path, name)
  return existsSync(file) ? readFileSync(file, 'utf8') : null
}

/** Writes one file of a working copy, in a folder of it if the name says
 *  so: to a neighbour first, then moved over, so a crash cannot leave it half
 *  written. */
export const writeWorkingFile = (path: string, name: string, text: string): void => {
  const file = join(path, name)
  mkdirSync(dirname(file), { recursive: true })
  const beside = join(dirname(file), `.${basename(file)}.${Date.now()}`)
  writeFileSync(beside, text, 'utf8')
  renameSync(beside, file)
}

/** Takes a whole folder away, a repo's included, and says whether it is gone.
 *  Git keeps its objects read-only, and on Windows the Node inside the app
 *  will not remove a read-only file, so each is made writable first. Never
 *  throws: what could not be cleared up must not hide why it was being cleared. */
export const removeFolder = (path: string): boolean => {
  if (!path || !existsSync(path)) return true
  const unlock = (folder: string): void => {
    for (const each of readdirSync(folder, { withFileTypes: true })) {
      if (each.isSymbolicLink()) continue
      const at = join(folder, each.name)
      if (each.isDirectory()) unlock(at)
      else chmodSync(at, 0o666)
    }
  }
  try {
    unlock(path)
    rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
    return true
  } catch {
    return false
  }
}

/** Takes one file out of a working copy, if it is there. */
export const removeWorkingFile = (path: string, name: string): void => rmSync(join(path, name), { force: true })
