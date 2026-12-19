// codegraph: tooling
// Films a user story in the real app, so a person reviews finished work by
// watching it: the window is opened as a page test opens it, a pointer and a
// line of words are drawn over the page, each step is slowed to a pace a
// person can follow, and the film, its pictures and what was checked behind
// the screen are kept in proof/<ticket>/ with a page to watch them on.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { ElectronApplication, Locator, Page } from 'playwright'
import { openTheApp } from '../yard.js'
import { reviewPage, type About } from './review-page.js'

/** One opening of the app inside a story: its film, and what it is of. */
export type Clip = { of: string; film: string }

/** What a filmed story came to, as the review page shows it. */
export type Told = {
  ticket: string
  id: string
  name: string
  /** The story in the person's words: "Signed out, I can still…". */
  says: string
  passed: boolean
  /** Why it failed, '' when it passed. */
  problem: string
  clips: Clip[]
  pictures: { name: string; file: string }[]
  /** What was checked where the film cannot show it, each as plain words. */
  checked: string[]
  /** What stood in for the real thing. */
  standIns: string[]
}

/** The app open in front of the camera, and the hands that work it. */
export type Stage = {
  page: Page
  /** Says what is about to happen, in a line under the page. */
  say: (words: string) => Promise<void>
  /** Moves the pointer to it, as a hand would, then clicks. */
  click: (what: Locator) => Promise<void>
  /** Clicks into a field and types, a key at a time. Clears what was there. */
  type: (field: Locator, words: string) => Promise<void>
  /** Waits for it to show, then rests on it long enough to read. */
  see: (what: Locator) => Promise<void>
  /** Rests, so a person watching can take the screen in. */
  rest: (ms?: number) => Promise<void>
  /** Keeps a picture of the page now. */
  picture: (name: string) => Promise<void>
}

/** What a story is handed to act with. */
export type Telling = {
  /** Opens the app on a computer of its own, filming; `of` names whose it is. */
  open: (of: string, home: string, env?: Record<string, string>) => Promise<Stage>
  /** Closes the app that was opened last, as when the next opens on another computer. */
  close: () => Promise<void>
  /** Checks something the film cannot show, and says so on the review page. */
  check: (words: string, holds: boolean | (() => boolean | Promise<boolean>)) => Promise<void>
}

const desktop = resolve(import.meta.dirname, '../..')

/** Where a ticket's proof is kept. Not in git: it is made again by filming. */
export const proofFolder = (ticket: string): string => join(desktop, 'proof', ticket)

const slug = (words: string): string =>
  words
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

/** Drawn over the page for the film only: a pointer that follows the mouse,
 *  a ring where it clicks, and a line of words along the bottom. */
const DRAW_OVER = `(() => {
  if (document.getElementById('film-pointer')) return
  const put = (id, css) => {
    const el = document.createElement('div')
    el.id = id
    el.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;' + css
    document.documentElement.appendChild(el)
    return el
  }
  const pointer = put('film-pointer', 'left:0;top:0;width:22px;height:22px;margin:-3px 0 0 -3px;transition:transform .05s linear;')
  pointer.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l15 8-6.5 1.8L9 18z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  const ring = put('film-ring', 'left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #ffb020;opacity:0;')
  const words = put('film-words', 'left:0;right:0;bottom:0;padding:10px 18px;font:600 15px/1.35 system-ui,sans-serif;color:#fff;background:rgba(12,14,20,.92);border-top:2px solid #ffb020;display:none;')
  const at = (x, y) => 'translate(' + x + 'px,' + y + 'px)'
  window.addEventListener('mousemove', (e) => { pointer.style.transform = at(e.clientX, e.clientY) }, true)
  window.addEventListener('mousedown', (e) => {
    ring.style.transition = 'none'
    ring.style.transform = at(e.clientX, e.clientY) + ' scale(.4)'
    ring.style.opacity = '1'
    requestAnimationFrame(() => {
      ring.style.transition = 'transform .45s ease-out, opacity .45s ease-out'
      ring.style.transform = at(e.clientX, e.clientY) + ' scale(1.25)'
      ring.style.opacity = '0'
    })
  }, true)
  window.__filmSay = (said) => { words.textContent = said; words.style.display = said ? 'block' : 'none' }
})()`

/** The app, opened as a page test opens it, out of reach of whoever is using
 *  this computer, and drawn whatever is in front of its window. */
const launch = (home: string, env: Record<string, string>): Promise<ElectronApplication> =>
  openTheApp(home, env, ['--disable-features=CalculateNativeWinOcclusion', '--disable-renderer-backgrounding'])

/** A camera on one page: every frame the page draws, kept with when it was
 *  drawn, then put together as one film. Playwright's own recorder never lets
 *  an Electron page finish loading, so the frames are asked of the page itself. */
type Camera = { cut: (to: string) => Promise<boolean> }

const camera = async (page: Page, frames: string): Promise<Camera> => {
  mkdirSync(frames, { recursive: true })
  const shots: { file: string; at: number }[] = []
  const session = await page.context().newCDPSession(page)
  session.on('Page.screencastFrame', (frame) => {
    const file = `${String(shots.length).padStart(5, '0')}.jpg`
    writeFileSync(join(frames, file), Buffer.from(frame.data, 'base64'))
    shots.push({ file, at: frame.metadata.timestamp ?? Date.now() / 1000 })
    void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => undefined)
  })
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 })
  return {
    cut: async (to) => {
      const end = Date.now() / 1000
      await session.send('Page.stopScreencast').catch(() => undefined)
      if (shots.length === 0) return false
      // Each frame stays up until the next was drawn; the last, until the cut.
      const lines = shots.flatMap((shot, i) => [`file '${shot.file}'`, `duration ${Math.max(0.02, (shots[i + 1]?.at ?? end) - shot.at).toFixed(3)}`])
      writeFileSync(join(frames, 'frames.txt'), `${[...lines, `file '${shots[shots.length - 1]?.file}'`].join('\n')}\n`)
      try {
        execFileSync(
          'ffmpeg',
          ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'frames.txt', '-vf', 'fps=25,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', to],
          { cwd: frames, windowsHide: true },
        )
      } catch (problem) {
        throw new Error(`Could not put the film together. Filming needs ffmpeg on this computer. ${problem instanceof Error ? problem.message : ''}`)
      }
      return true
    },
  }
}

const stageOn = (page: Page, pictures: Told['pictures'], folder: string, id: string): Stage => {
  let at = { x: 40, y: 40 }
  const rest = (ms = 900): Promise<void> => page.waitForTimeout(ms)
  const moveTo = async (what: Locator): Promise<void> => {
    await what.waitFor({ state: 'visible', timeout: 15_000 })
    await what.scrollIntoViewIfNeeded()
    const box = await what.boundingBox()
    if (!box) throw new Error('nothing to point at')
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const far = Math.hypot(to.x - at.x, to.y - at.y)
    await page.mouse.move(to.x, to.y, { steps: Math.max(12, Math.round(far / 14)) })
    at = to
    await rest(250)
  }
  return {
    page,
    rest,
    say: async (words) => {
      await page.evaluate((said) => (window as unknown as { __filmSay?: (s: string) => void }).__filmSay?.(said), words)
      await rest(1100)
    },
    click: async (what) => {
      await moveTo(what)
      await page.mouse.down()
      await page.mouse.up()
      await rest(600)
    },
    type: async (field, words) => {
      await moveTo(field)
      await page.mouse.down()
      await page.mouse.up()
      await field.fill('')
      await field.pressSequentially(words, { delay: 45 })
      await rest(500)
    },
    see: async (what) => {
      await what.waitFor({ state: 'visible', timeout: 20_000 })
      await rest(1500)
    },
    picture: async (name) => {
      const file = `${id}-${slug(name)}.png`
      await page.screenshot({ path: join(folder, file) })
      pictures.push({ name, file })
    },
  }
}

/** Films one story and keeps what it came to. A story that fails is still
 *  kept, film and all, marked as failed, and then fails its test. */
export const film = async (
  story: { ticket: string; id: string; name: string; says: string; standIns?: string[] },
  act: (telling: Telling) => Promise<void>,
): Promise<void> => {
  const folder = proofFolder(story.ticket)
  mkdirSync(folder, { recursive: true })
  const told: Told = { ...story, standIns: story.standIns ?? [], passed: false, problem: '', clips: [], pictures: [], checked: [] }
  const complaints: string[] = []
  let open: { app: ElectronApplication; page: Page; of: string; camera: Camera; frames: string } | null = null

  const close = async (): Promise<void> => {
    if (!open) return
    const { app, page, of, camera: filming, frames } = open
    open = null
    await page.waitForTimeout(900)
    const file = `${story.id}-${told.clips.length + 1}-${slug(of)}.mp4`
    const made = await filming.cut(join(folder, file)).finally(() => app.close())
    rmSync(frames, { recursive: true, force: true })
    if (made) told.clips.push({ of, film: file })
  }

  const telling: Telling = {
    close,
    open: async (of, home, env = {}) => {
      await close()
      const app = await launch(home, env)
      // What the app itself complains of, kept for a story that fails.
      app.process().stderr?.on('data', (said: Buffer) => complaints.push(...said.toString('utf8').split(/\r?\n/).filter((line) => line.trim() && !/DevTools|ERROR:|WARNING:/.test(line))))
      const page = await app.firstWindow()
      await page.addInitScript(DRAW_OVER)
      await page.waitForLoadState('load')
      await page.evaluate(DRAW_OVER)
      const frames = join(folder, 'raw', `${story.id}-${told.clips.length + 1}`)
      open = { app, page, of, camera: await camera(page, frames), frames }
      return stageOn(page, told.pictures, folder, story.id)
    },
    check: async (words, holds) => {
      const held = typeof holds === 'function' ? await holds() : holds
      if (!held) throw new Error(`Not so: ${words}`)
      told.checked.push(words)
    },
  }

  let failure: unknown = null
  try {
    await act(telling)
    told.passed = true
  } catch (problem) {
    failure = problem
    told.problem = problem instanceof Error ? problem.message.split('\n')[0] ?? '' : String(problem)
    if (complaints.length) told.problem += ` The app logged: ${complaints.slice(-6).join(' | ')}`
    const page = (open as { page: Page } | null)?.page
    await page?.screenshot({ path: join(folder, `${story.id}-failed.png`) }).then(
      () => told.pictures.push({ name: 'Where it failed', file: `${story.id}-failed.png` }),
      () => undefined,
    )
  }
  await close().catch(() => undefined)
  rmSync(join(folder, 'raw'), { recursive: true, force: true })
  writeFileSync(join(folder, `${story.id}.json`), `${JSON.stringify(told, null, 2)}\n`)
  writeReview(story.ticket)
  if (failure) throw failure
}

/** Says what a ticket's proof is of as a whole: its title, the stand-ins
 *  every story shares, what was not tried and what filming turned up. */
export const about = (ticket: string, said: About): void => {
  mkdirSync(proofFolder(ticket), { recursive: true })
  writeFileSync(join(proofFolder(ticket), 'about.json'), `${JSON.stringify(said, null, 2)}\n`)
  writeReview(ticket)
}

/** Writes the page a person watches a ticket's stories on, from every story
 *  filmed for it so far. */
export const writeReview = (ticket: string): void => {
  const folder = proofFolder(ticket)
  const aboutFile = join(folder, 'about.json')
  const said: About = existsSync(aboutFile) ? (JSON.parse(readFileSync(aboutFile, 'utf8')) as About) : { title: '', standIns: [], notTried: [], found: [] }
  const stories = readdirSync(folder)
    .filter((name) => name.endsWith('.json') && name !== 'about.json')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')) as Told)
  writeFileSync(join(folder, 'index.html'), reviewPage(ticket, said, stories))
}
