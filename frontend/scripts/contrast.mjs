/**
 * Check the contrast of every piece of text against the pixels behind it, in both themes.
 *
 * Automated checkers skip text over gradients, images and glass. This one hides the text, takes a
 * picture of what is behind it, and compares each text colour with the closest pixel. Needs the site
 * on WEBSITE_URL and its API. Fails below 4.5 to 1, or 3 to 1 for large text (WCAG 2.2, 1.4.3).
 */
import puppeteer from 'puppeteer'
import { each, PAGES } from './pages.mjs'

const base = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const pages = process.env.PATHS?.split(' ') || PAGES
const widths = (process.env.WIDTHS || '1440,390').split(',').map(Number)

/** Runs in the page: every visible line of text, with its colour and the boxes it fills. */
function readText() {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = color => {
    canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const found = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const node = walk.currentNode, element = node.parentElement
    if (!node.textContent.trim() || element.closest('script,style,option,.sr-only,[aria-disabled=true],:disabled')) continue
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const style = getComputedStyle(element)
    let opacity = 1
    for (let e = element; e; e = e.parentElement) opacity *= getComputedStyle(e).opacity
    const range = document.createRange(); range.selectNodeContents(node)
    // Only what shows: cut off anything outside a scrolling or clipped parent.
    const clips = []
    for (let e = element; e; e = e.parentElement) if (getComputedStyle(e).overflowX !== 'visible') clips.push(e.getBoundingClientRect())
    const visible = box => {
      const left = Math.max(box.left, ...clips.map(clip => clip.left)), right = Math.min(box.right, ...clips.map(clip => clip.right))
      // Letters fill the middle of a line. Its top and bottom edge can touch a border, which is not behind the text.
      return { x: left, y: box.top + box.height * .15, width: right - left, height: box.height * .7 }
    }
    const boxes = [...range.getClientRects()].map(visible).filter(box => box.width > 2 && box.height > 2).filter(box => {
      // Skip text that is clipped away or covered by something else.
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      const top = document.elementFromPoint(x, y)
      return top && (element.contains(top) || top.contains(element))
    })
    const size = parseFloat(style.fontSize)
    if (boxes.length) found.push({ text: node.textContent.trim().slice(0, 50), color: rgba(element.closest('svg') ? style.fill : style.color), opacity, boxes, large: size >= 24 || (size >= 18.66 && style.fontWeight >= 700) })
  }
  return found
}

/** Runs in an empty page: the lowest contrast of each text over the picture behind it. */
async function compare(picture, texts) {
  const image = await createImageBitmap(await (await fetch(picture)).blob())
  const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
  canvas.drawImage(image, 0, 0)
  const luminance = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
  return texts.map(({ text, color, opacity, boxes, large }) => {
    let lowest = 21
    for (const { x, y, width, height } of boxes) {
      const left = Math.max(0, Math.round(x)), top = Math.max(0, Math.round(y))
      const w = Math.min(Math.round(width), image.width - left), h = Math.min(Math.round(height), image.height - top)
      if (w < 1 || h < 1) continue
      const { data } = canvas.getImageData(left, top, w, h)
      const ratios = []
      for (let i = 0; i < data.length; i += 4 * 7) {
        const back = [data[i], data[i + 1], data[i + 2]]
        const front = back.map((v, c) => color[c] * color[3] * opacity + v * (1 - color[3] * opacity))
        const a = luminance(front), b = luminance(back)
        ratios.push((Math.max(a, b) + .05) / (Math.min(a, b) + .05))
      }
      // The lowest 2% are edges of icons and borders that touch the box, not what the letters sit on.
      ratios.sort((a, b) => a - b)
      lowest = Math.min(lowest, ratios[Math.floor(ratios.length * .02)])
    }
    return { text, ratio: lowest, needed: large ? 3 : 4.5 }
  })
}

const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
const judge = await browser.newPage()
const jobs = ['light', 'dark'].flatMap(theme => widths.flatMap(width => pages.map(path => ({ theme, width, path }))))
let checked = 0
const failures = []

async function check({ theme, width, path }) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  try {
    await page.evaluateOnNewDocument(value => localStorage.setItem('adam-theme', value), theme)
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await page.setViewport({ width, height: 900 })
    await page.goto(base + path, { waitUntil: 'networkidle0' })
    await page.waitForSelector('main :is(h1, h2)', { timeout: 10_000 })
    const height = await page.evaluate(() => Math.min(6000, Math.max(document.documentElement.scrollHeight, 200 + (document.querySelector('main')?.scrollHeight || 0))))
    await page.setViewport({ width, height })
    await new Promise(done => setTimeout(done, 150))
    const texts = await page.evaluate(readText)
    await page.addStyleTag({ content: '*,::before,::after,::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important;transition:none!important}svg text,svg tspan{fill:transparent!important}' })
    const picture = `data:image/png;base64,${await page.screenshot({ encoding: 'base64' })}`
    const results = await judge.evaluate(compare, picture, texts)
    checked += results.length
    for (const result of results) if (result.ratio < result.needed - .005) failures.push({ theme, width, path, text: result.text, ratio: Number(result.ratio.toFixed(2)) })
  } catch (error) { throw new Error(`${path} at ${width} px in ${theme}: ${error.message}`) } finally { await context.close() }
}

await each(jobs, check, 6)
await browser.close()
if (failures.length) console.table(failures.sort((a, b) => a.ratio - b.ratio).slice(0, 40))
console.log(`${checked} pieces of text checked in both themes, ${failures.length} below the standard.`)
process.exitCode = failures.length || !checked ? 1 : 0
