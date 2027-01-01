/**
 * Open every page at phone, tablet, laptop and wide widths. Each must draw without errors, have one
 * main heading, fit the screen, and pass the axe accessibility rules (WCAG 2.2 A and AA).
 * Needs the site on WEBSITE_URL and its API. Colour contrast is measured by contrast.mjs.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import puppeteer from 'puppeteer'
import { each, PAGES } from './pages.mjs'

const base = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const widths = (process.env.WIDTHS || '320,390,768,1440,2560').split(',').map(Number)
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
const problems = []

await each(widths.flatMap(width => PAGES.map(path => ({ width, path }))), async ({ width, path }) => {
  const report = problem => problems.push({ width, path, problem })
  // A window of its own: Chrome does not draw tabs in the background.
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  page.on('pageerror', error => report(error.message))
  page.on('console', message => { if (message.type() === 'error') report(message.text()) })
  try {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await page.setViewport({ width, height: 900, hasTouch: width < 1024, isMobile: width < 1024 })
    await page.goto(base + path, { waitUntil: 'networkidle0', timeout: 60_000 })
    await page.waitForSelector('main h1')
    // Let fonts arrive and the layout that depends on them settle.
    await page.evaluate(() => document.fonts.ready.then(() => new Promise(done => setTimeout(done, 300))))
    const { headings, overflow } = await page.evaluate(() => ({ headings: document.querySelectorAll('h1').length,
      overflow: [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > innerWidth + 1 && !element.closest('.table-wrap, .tabs, .raw, .tissue, .sr-only, .interval-scale')).slice(0, 3).map(element => `${element.tagName}.${element.className}`) }))
    if (headings !== 1) report(`${headings} main headings`)
    if (overflow.length) report(`wider than the screen: ${overflow.join(', ')}`)
    // On phones and tablets, everything that is not a word in a sentence is easy to hit with a thumb.
    if (width < 1024) {
      const small = await page.evaluate(() => [...document.querySelectorAll('a, button, select, summary, textarea, input')].filter(element => {
        if (element.matches('.term, .cite, .skip-link, .table .link, p .link, .papers .link') || element.closest('[popover]:not(:popover-open)') || !element.checkVisibility()) return false
        const { width, height } = (element.closest('.check, .theme-picker label') ?? element).getBoundingClientRect()
        return width > 1 && (height < 43.5 || width < 43.5)
      }).map(element => { const { width, height } = element.getBoundingClientRect(); return `${element.getAttribute('aria-label') ?? element.innerText ?? element.tagName} ${Math.round(width)}×${Math.round(height)}` }))
      if (small.length) report(`small targets: ${[...new Set(small)].slice(0, 4).join(', ')}`)
    }
    await page.evaluate(axe)
    const broken = await page.evaluate(() => window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { 'color-contrast': { enabled: false } } }).then(({ violations }) => violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 2).map(node => node.html.slice(0, 120)).join(' ')}`)))
    broken.forEach(report)
  } catch (error) { report(error.message) } finally { await context.close() }
}, 6)
await browser.close()
for (const { width, path, problem } of problems) console.log(`${path} at ${width} px: ${problem}`)
console.log(`${PAGES.length} pages at ${widths.length} widths, ${problems.length} problems.`)
process.exitCode = problems.length ? 1 : 0
