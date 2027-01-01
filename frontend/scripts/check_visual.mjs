/**
 * Compare pages with the saved pictures in visual/, so a change in one place cannot quietly move another.
 *
 *   node scripts/check_visual.mjs            # fail when a page looks different
 *   node scripts/check_visual.mjs --update   # accept how the pages look now; review the new pictures
 *
 * Needs the site on WEBSITE_URL with its API. A page that differs is written to visual/different/.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer'
import { each } from './pages.mjs'

const SHOTS = [
  ['overview', '/overview'], ['participants', '/patients'], ['record', '/patients?participant=CH1-011'],
  ['reliability', '/evidence/reliability'], ['medicines', '/evidence/medicines'], ['analyze', '/analyze'],
  ['assistant', '/assistant'], ['settings', '/settings'],
].flatMap(([name, path]) => [{ name: `${name}-phone-light`, path, width: 390, theme: 'light' }, { name: `${name}-laptop-dark`, path, width: 1280, theme: 'dark' }])
const MOST = 0.001 // Share of pixels that may differ. Text edges vary a little between machines.
const base = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const folder = join(import.meta.dirname, '../visual'), different = join(folder, 'different')
const update = process.argv.includes('--update')
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--font-render-hinting=none', '--force-color-profile=srgb'] })
rmSync(different, { recursive: true, force: true })
mkdirSync(folder, { recursive: true })

/** Share of pixels that differ clearly, or a sentence when the sizes differ. */
async function compare(page, before, after) {
  return page.evaluate(async images => {
    const [a, b] = await Promise.all(images.map(async data => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = new OffscreenCanvas(picture.width, picture.height), context = canvas.getContext('2d')
      context.drawImage(picture, 0, 0)
      return context.getImageData(0, 0, picture.width, picture.height)
    }))
    if (a.width !== b.width || a.height !== b.height) return `was ${a.width}×${a.height}, is ${b.width}×${b.height}`
    let count = 0
    for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 48) count++
    return count / (a.data.length / 4)
  }, [before.toString('base64'), after.toString('base64')])
}

let problems = 0
await each(SHOTS, async ({ name, path, width, theme }) => {
  const context = await browser.createBrowserContext(), page = await context.newPage()
  try {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: theme }])
    await page.setViewport({ width, height: 900, hasTouch: width < 1024, isMobile: width < 1024, deviceScaleFactor: 1 })
    await page.goto(base + path, { waitUntil: 'networkidle0', timeout: 60_000 })
    await page.waitForSelector('main h1')
    await page.evaluate(() => document.fonts.ready.then(() => new Promise(done => setTimeout(done, 400))))
    const picture = Buffer.from(await page.screenshot()), file = join(folder, `${name}.png`)
    if (update) return writeFileSync(file, picture)
    const result = existsSync(file) ? await compare(await context.newPage(), readFileSync(file), picture) : 'has no saved picture'
    if (typeof result === 'number' && result <= MOST) return
    problems++
    mkdirSync(different, { recursive: true })
    writeFileSync(join(different, `${name}.png`), picture)
    console.log(`${name}: ${typeof result === 'number' ? `${(result * 100).toFixed(2)}% of the picture differs` : result}`)
  } finally { await context.close() }
})
await browser.close()
console.log(update ? `Saved ${SHOTS.length} pictures.` : `${SHOTS.length} pictures compared, ${problems} different.`)
process.exitCode = problems ? 1 : 0
