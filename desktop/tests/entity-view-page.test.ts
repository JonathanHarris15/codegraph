// codegraph: test page canvas
import { readFileSync, writeFileSync } from 'node:fs'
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

/** Flies the graph to Garment, so it sits in the middle of the canvas, and clicks it. */
const openGarment = async (): Promise<void> => {
  const view = page.getByRole('region', { name: 'Ontology map' })
  await view.getByLabel('Find in the graph').fill('Garment')
  await page.waitForTimeout(1500)
  const box = (await view.getByLabel('Ontology graph').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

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

const openGarmentIfClosed = async (): Promise<void> => {
  if (!(await page.getByRole('group', { name: "Garment's lifecycle" }).count())) await openGarment()
}

afterAll(async () => {
  await app?.close()
  closeYard(yard)
})

describe('an entity opened on the ontology graph', () => {
  it('blooms into its statuses and moves, each move saying what sets it off', async () => {
    await openGarment()
    const bloom = page.getByRole('group', { name: "Garment's lifecycle" })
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
    await page.getByRole('group', { name: "Garment's lifecycle" }).getByRole('button', { name: 'Status sold', exact: true }).waitFor({ timeout: PATIENCE })
    const until = Date.now() + PATIENCE
    while (!readFileSync(join(repo, 'codegraph/terms/garment.md'), 'utf8').includes('sold:') && Date.now() < until) await page.waitForTimeout(100)
    expect(readFileSync(join(repo, 'codegraph/terms/garment.md'), 'utf8')).toContain('    sold:')
  })

  it('closes with Escape back to the whole graph, leaving the ontology map open', async () => {
    await openGarmentIfClosed()
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Escape')
    await page.getByLabel('What the graph shows').waitFor({ timeout: PATIENCE })
    expect(await page.getByRole('group', { name: "Garment's lifecycle" }).count()).toBe(0)
    expect(await page.getByRole('region', { name: 'Ontology map' }).isVisible()).toBe(true)
  })

  it('opens a sketch with its store on it, to change the store as a proposal', async () => {
    await openGarment()
    await page.getByRole('button', { name: 'Change the store on a sketch' }).click()
    const name = page.getByLabel('Sketch name')
    await name.waitFor({ timeout: PATIENCE })
    expect(await name.inputValue()).toMatch(/^Change garments \(sketch /)
    await page.locator('.map-world').getByRole('button', { name: 'garments', exact: true }).waitFor({ timeout: PATIENCE })
    expect(await page.getByRole('region', { name: 'Ontology map' }).count()).toBe(0)
    await picture('entity-store-sketch')
  })
})
