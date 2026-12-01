// codegraph: test page canvas
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ElectronApplication, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { aWardrobeRepo, closeYard, openTheApp, openYard, type Yard } from './yard.js'

/** An entity opened on the ontology graph (ADR 0043): the rest of the graph
 *  goes, the entity blooms into its statuses and moves, a small map of the
 *  architecture sits on the left and its entry on the right, and picking
 *  anything lights what it runs through in all three. */
const PATIENCE = 15_000
const pictures = process.env.CODEGRAPH_PICTURES ?? ''

let yard: Yard
let app: ElectronApplication
let page: Page
let repo = ''

const picture = async (name: string): Promise<void> => {
  if (pictures) await page.screenshot({ path: join(pictures, `${name}.png`) })
}
const pressed = async (name: string | RegExp): Promise<string | null> => page.getByRole('button', { name, exact: typeof name === 'string' }).first().getAttribute('aria-pressed')

/** Flies the graph to Garment, so it sits in the middle of the canvas, and
 *  clicks it: once for its two cards, twice for its lifecycle. */
const clickGarment = async (times: 1 | 2): Promise<void> => {
  const view = page.getByRole('region', { name: 'Ontology map' })
  const opened = times === 2 ? page.getByRole('group', { name: "Garment's lifecycle", exact: true }) : page.getByRole('complementary', { name: 'Across the architecture' })
  // The graph may still be settling, so it flies to Garment again until a click lands on it.
  for (let tries = 0; tries < 4 && !(await opened.count()); tries++) {
    await view.getByLabel('Find in the graph').fill('')
    await view.getByLabel('Find in the graph').fill('Garment')
    await page.waitForTimeout(1500)
    const box = (await view.getByLabel('Ontology graph').boundingBox())!
    if (times === 2) await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await opened.first().waitFor({ timeout: 3000 }).catch(() => undefined)
  }
}
const openGarment = (): Promise<void> => clickGarment(2)
/** Waits until the term's file says what is wanted, as the entry writes it once typing settles. */
const fileSays = async (words: string): Promise<string> => {
  const until = Date.now() + PATIENCE
  let text = ''
  while (Date.now() < until) {
    text = readFileSync(join(repo, 'codegraph/terms/garment.md'), 'utf8')
    if (text.includes(words)) break
    await page.waitForTimeout(100)
  }
  return text
}
const blur = (): Promise<void> => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

beforeAll(async () => {
  yard = openYard('entity-view-page')
  repo = aWardrobeRepo(yard)
  writeFileSync(
    join(yard.home, 'projects.json'),
    JSON.stringify({ version: 2, projects: [{ id: 'wardrobe', name: 'Wardrobe', createdAt: '', systems: [{ id: 'wardrobe', name: 'wardrobe', path: repo, remote: '' }] }] }),
  )
  app = await openTheApp(yard.home)
  page = await app.firstWindow()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Open Wardrobe', exact: true }).dblclick({ timeout: PATIENCE })
  await page.getByRole('button', { name: 'Ontology map' }).click({ timeout: PATIENCE })
  const view = page.getByRole('region', { name: 'Ontology map' })
  await view.getByLabel('Ontology graph').waitFor({ timeout: PATIENCE })
  await view.getByRole('button', { name: 'Motion' }).click()
}, 60_000)


afterAll(async () => {
  await app?.close()
  closeYard(yard)
})

describe('an entity opened on the ontology graph', () => {
  it('opens its two cards with one click, over the graph as it is', async () => {
    await clickGarment(1)
    await page.getByRole('complementary', { name: 'Across the architecture' }).waitFor({ timeout: PATIENCE })
    await page.getByRole('article', { name: 'Term Garment' }).waitFor()
    // The graph is still there to look at and use.
    expect(await page.getByLabel('Find in the graph').isVisible()).toBe(true)
    expect(await page.getByLabel('What the graph shows').isVisible()).toBe(true)
    expect(await page.getByRole('group', { name: "Garment's lifecycle", exact: true }).count()).toBe(0)
    await picture('entity-cards')
  })

  it('blooms into its statuses and moves on a double click, each move saying what sets it off', async () => {
    await blur()
    await page.keyboard.press('Escape')
    await openGarment()
    const bloom = page.getByRole('group', { name: "Garment's lifecycle", exact: true })
    await bloom.waitFor({ timeout: PATIENCE })
    for (const s of ['cutting', 'tagging', 'failed', 'staged']) await bloom.getByRole('button', { name: `Status ${s}`, exact: true }).waitFor()
    await bloom.getByRole('button', { name: 'Status merged, an end' }).waitFor()
    await bloom.getByRole('button', { name: 'Move saveTags, cutout-kept › tagging' }).waitFor({ timeout: PATIENCE })
    await bloom.getByRole('button', { name: 'Move sendBackToTagging, not built' }).waitFor()
    // Nothing else of the graph is left to use.
    expect(await page.getByLabel('What the graph shows').isVisible()).toBe(false)
    expect(await page.getByLabel('Find in the graph').isVisible()).toBe(false)
    await page.waitForTimeout(900)
    await picture('entity-open')
  })

  it('shows the cards it lives across on a small map, and its entry with its lifecycle', async () => {
    const cards = page.getByRole('complementary', { name: 'Across the architecture' })
    for (const card of ['trigger cutout-kept', 'feature tagging', 'module garments-manager', 'store garments', 'page upload']) await cards.getByRole('button', { name: card, exact: true }).waitFor()
    await cards.getByRole('button', { name: 'feature list-closet, only reads it' }).waitFor()
    const entry = page.getByRole('article', { name: 'Term Garment' })
    expect(await entry.getByLabel('Field that holds the status').inputValue()).toBe('status')
    expect(await entry.getByRole('group', { name: 'Statuses' }).textContent()).toContain('merged')
  })

  it('lights what a move runs through, on the graph, on the small map and in the entry', async () => {
    await page.getByRole('button', { name: 'Move saveTags, cutout-kept › tagging' }).click()
    expect(await pressed('Move saveTags, cutout-kept › tagging')).toBe('true')
    expect(await pressed('trigger cutout-kept')).toBe('true')
    expect(await pressed('feature tagging')).toBe('true')
    expect(await pressed('store garments')).toBe('true')
    expect(await pressed('trigger photo-kept')).toBe('false')
    expect(await pressed('Pick saveTags')).toBe('true')
    expect(await page.getByRole('article', { name: 'Term Garment' }).textContent()).toContain('Started by cutout-kept; called by tagging.')
    await picture('entity-move-picked')
  })

  it('lights a status picked in the entry on the graph, and a card picked on the small map', async () => {
    await page.getByRole('article', { name: 'Term Garment' }).getByRole('group', { name: 'Statuses' }).getByRole('button', { name: 'failed' }).click()
    expect(await pressed('Status failed')).toBe('true')
    expect(await page.getByLabel('What failed means').isVisible()).toBe(true)
    await page.getByRole('button', { name: 'trigger photo-kept', exact: true }).click()
    expect(await pressed('Move saveCutout, photo-kept › cutting')).toBe('false')
    expect(await page.getByRole('complementary', { name: 'Across the architecture' }).textContent()).toContain('photo-kept runs saveCutout, markFailed.')
  })

  it("writes a status added in the entry to the term's file, and blooms it out", async () => {
    await page.getByLabel('Add a status').fill('sold')
    await page.getByLabel('Add a status').press('Enter')
    await page.getByRole('group', { name: "Garment's lifecycle", exact: true }).getByRole('button', { name: 'Status sold', exact: true }).waitFor({ timeout: PATIENCE })
    expect(await fileSays('    sold:')).toContain('    sold:')
  })

  it('changes a move by switching the statuses it goes from and to, and adds one the same way', async () => {
    const entry = page.getByRole('article', { name: 'Term Garment' })
    await entry.getByRole('button', { name: 'Change saveTags' }).click()
    const editor = entry.getByRole('form', { name: 'Change saveTags' })
    await editor.getByRole('group', { name: 'Goes to' }).getByRole('button', { name: 'sold' }).click()
    await editor.getByRole('button', { name: 'Done' }).click()
    expect(await fileSays('saveTags: tagging -> staged, sold')).toContain('    saveTags: tagging -> staged, sold')

    await entry.getByRole('button', { name: 'Add a move' }).click()
    const adding = entry.getByRole('form', { name: 'New move' })
    await adding.getByLabel('Move name').fill('sell')
    await adding.getByRole('group', { name: 'Goes from' }).getByRole('button', { name: 'staged' }).click()
    await adding.getByRole('group', { name: 'Goes to' }).getByRole('button', { name: 'sold' }).click()
    await adding.getByRole('button', { name: 'Done' }).click()
    expect(await fileSays('sell: staged -> sold')).toContain('    sell: staged -> sold')
    expect(await entry.getByRole('list', { name: 'Moves' }).textContent()).toContain('Not built: no move tag in the code says it yet.')
    await picture('entity-moves')
  })

  it('steps back with Escape: the lifecycle first, then the cards, leaving the ontology map open', async () => {
    await blur()
    await page.keyboard.press('Escape')
    await page.getByLabel('What the graph shows').waitFor({ timeout: PATIENCE })
    expect(await page.getByRole('group', { name: "Garment's lifecycle", exact: true }).count()).toBe(0)
    expect(await page.getByRole('complementary', { name: 'Across the architecture' }).isVisible()).toBe(true)
    await page.keyboard.press('Escape')
    await page.getByRole('complementary', { name: 'Across the architecture' }).waitFor({ state: 'detached', timeout: PATIENCE })
    expect(await page.getByRole('region', { name: 'Ontology map' }).isVisible()).toBe(true)
  })

  it('keeps entities in a group of their own in the dictionary, and opens one with its lifecycle and small map beside its entry', async () => {
    await page.getByRole('tab', { name: /Dictionary/ }).click()
    const index = page.getByRole('navigation', { name: 'Terms and decisions' })
    const groups = await index.locator('.od-group').allTextContents()
    expect(groups.slice(0, 2)).toEqual(['Entities', 'Terms'])
    await index.getByRole('button', { name: /^Garment/ }).click()
    const drawing = page.getByRole('group', { name: "Garment's lifecycle", exact: true })
    await drawing.waitFor({ timeout: PATIENCE })
    await page.getByRole('region', { name: 'Across the architecture' }).getByRole('button', { name: 'trigger cutout-kept', exact: true }).waitFor({ timeout: PATIENCE })
    // It opens on its top, at a size to read; Fit brings the whole of it into view.
    await page.getByRole('group', { name: "Zoom Garment's lifecycle" }).getByRole('button', { name: 'Fit' }).click()
    await drawing.getByRole('button', { name: 'Move saveTags, cutout-kept › tagging' }).click()
    expect(await pressed('trigger cutout-kept')).toBe('true')
    expect(await pressed('Pick saveTags')).toBe('true')
    await page.waitForTimeout(800)
    await picture('entity-dictionary')
  })

  it('draws the lifecycle and the architecture on small canvases of their own, to zoom and pan', async () => {
    const tools = page.getByRole('group', { name: "Zoom Garment's lifecycle" })
    const zoom = tools.locator('.mc-zoom')
    const drawing = page.getByRole('group', { name: "Garment's lifecycle", exact: true })
    const moved = (): Promise<string | null> => drawing.locator(':scope > g').getAttribute('transform')
    const fitted = await zoom.textContent()
    await tools.getByRole('button', { name: 'Zoom in' }).click()
    expect(Number.parseInt((await zoom.textContent())!)).toBeGreaterThan(Number.parseInt(fitted!))
    const before = await moved()
    const box = (await drawing.boundingBox())!
    await page.mouse.move(box.x + 12, box.y + box.height - 12)
    await page.mouse.down()
    await page.mouse.move(box.x + 80, box.y + box.height - 60, { steps: 5 })
    await page.mouse.up()
    expect(await moved()).not.toBe(before)
    await tools.getByRole('button', { name: 'Fit' }).click()
    // Fit shows the whole of it, at most as close as it opened.
    expect(Number.parseInt((await zoom.textContent())!)).toBeLessThanOrEqual(Number.parseInt(fitted!))
    // A click on what is drawn still picks it.
    await drawing.getByRole('button', { name: 'Status staged', exact: true }).click()
    expect(await pressed('Status staged')).toBe('true')
    await page.getByRole('group', { name: 'Zoom Where a garment lives in the architecture' }).getByRole('button', { name: 'Zoom out' }).click()
    await picture('entity-dictionary-canvases')
  })

  it('deletes a term, and a decision, once asked beside the button', async () => {
    const index = page.getByRole('navigation', { name: 'Terms and decisions' })
    await index.getByRole('button', { name: /^New term in/ }).click()
    const entry = page.getByRole('article', { name: /^Term New term/ })
    await entry.waitFor({ timeout: PATIENCE })
    const name = (await entry.getAttribute('aria-label'))!.replace(/^Term /, '')
    const file = join(repo, 'codegraph', 'terms', `${name.toLowerCase().replace(/ /g, '-')}.md`)
    const until = Date.now() + PATIENCE
    while (!existsSync(file) && Date.now() < until) await page.waitForTimeout(100)
    await entry.getByRole('button', { name: 'Delete' }).click()
    await entry.getByRole('alertdialog', { name: `Delete ${name}?` }).getByRole('button', { name: 'Delete' }).click()
    await expect.poll(() => existsSync(file), { timeout: PATIENCE }).toBe(false)
    await expect.poll(() => index.getByRole('button', { name: new RegExp(`^${name}`) }).count(), { timeout: PATIENCE }).toBe(0)

    await index.getByRole('button', { name: /^New decision in/ }).click()
    const adr = page.getByRole('article', { name: 'ADR 1' })
    await adr.waitFor({ timeout: PATIENCE })
    const adrFile = join(repo, 'codegraph', 'adr', '0001-a-new-decision.md')
    while (!existsSync(adrFile) && Date.now() < until + PATIENCE) await page.waitForTimeout(100)
    await adr.getByRole('button', { name: 'Delete' }).click()
    await adr.getByRole('alertdialog', { name: 'Delete ADR 1?' }).getByRole('button', { name: 'Delete' }).click()
    await expect.poll(() => existsSync(adrFile), { timeout: PATIENCE }).toBe(false)
    await page.getByRole('tab', { name: /Graph/ }).click()
  })

  it('opens a sketch with its store on it, to change the store as a proposal', async () => {
    await clickGarment(1)
    await page.getByRole('button', { name: 'Change the store on a sketch' }).click()
    const name = page.getByLabel('Sketch name')
    await name.waitFor({ timeout: PATIENCE })
    expect(await name.inputValue()).toMatch(/^Change garments \(sketch /)
    await page.locator('.map-world').getByRole('button', { name: 'garments', exact: true }).waitFor({ timeout: PATIENCE })
    expect(await page.getByRole('region', { name: 'Ontology map' }).count()).toBe(0)
    await picture('entity-store-sketch')
  })
})
