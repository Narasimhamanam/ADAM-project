/**
 * How long the page takes to react to taps, clicks and typing, with a processor slowed four times.
 * Prints the slowest reaction on each page, from press to next paint, as Chrome's Event Timing reports it.
 * These are lab results for this machine. Real INP comes from real visitors.
 */
import puppeteer from 'puppeteer'

const base = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
const phone = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const laptop = { width: 1440, height: 900 }
const settle = () => new Promise(done => setTimeout(done, 700))
const FLOWS = {
  'Participants: type, filter, open': ['/patients', async page => {
    await page.type('main input', 'CH1', { delay: 90 }); await settle()
    await page.click('.people li:nth-child(2) a'); await page.waitForSelector('.visit-list')
  }],
  'Record: change visit and tab': ['/patients?participant=CH1-011', async page => {
    await page.click('.visit-list li:nth-child(2) a'); await settle()
    await page.click('.tabs [role=tab]:nth-of-type(2), .tabs a:nth-of-type(2)'); await settle()
  }],
  'Reliability: open from Overview': ['/overview', async page => { await page.click('.next-steps a[href^="/evidence"]'); await page.waitForSelector('#why') }],
  'Search: open and type': ['/overview', async page => { await page.click('.search-button'); await page.waitForSelector('[role=combobox]'); await page.keyboard.type('calib', { delay: 90 }) }],
  'AIRA: type a question': ['/assistant', async page => { await page.type('.composer textarea', 'Does butyrate lower amyloid?', { delay: 60 }) }],
}
for (const [device, viewport] of [['phone', phone], ['laptop', laptop]]) for (const [name, [path, act]] of Object.entries(FLOWS)) {
  const context = await browser.createBrowserContext(), page = await context.newPage()
  await page.setViewport(viewport)
  await page.goto(base + path, { waitUntil: 'networkidle0' })
  await page.evaluate(() => {
    window.reactions = []
    new PerformanceObserver(list => list.getEntries().forEach(entry => entry.interactionId && window.reactions.push([entry.name, entry.duration]))).observe({ type: 'event', durationThreshold: 16, buffered: false })
  })
  await page.emulateCPUThrottling(4)
  await act(page)
  await settle()
  const reactions = await page.evaluate(() => window.reactions)
  const [event, slowest] = reactions.sort((a, b) => b[1] - a[1])[0] ?? []
  // Chrome does not report anything faster than 16 ms.
  console.log(`${device.padEnd(7)}${name.padEnd(36)}${event ? `${String(slowest).padStart(5)} ms  ${event}` : ' under 16 ms'}`)
  await context.close()
}
await browser.close()
