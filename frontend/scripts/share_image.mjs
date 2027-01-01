/** Draw public/share.png, the picture shown when someone shares a link. Run it while the site is on WEBSITE_URL. */
import { join } from 'node:path'
import puppeteer from 'puppeteer'

const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 630 })
await page.goto((process.env.WEBSITE_URL || 'http://127.0.0.1:3000') + '/overview', { waitUntil: 'networkidle0' })
// The real headline over the site's own tissue and glass, so the picture follows the design.
await page.evaluate(() => {
  const tissue = document.querySelector('.tissue svg').cloneNode(true)
  tissue.setAttribute('preserveAspectRatio', 'none')
  tissue.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
  const slide = document.createElement('div')
  slide.style.cssText = 'position:absolute;left:72px;right:72px;bottom:72px;padding:56px 60px;border-radius:28px;background:var(--glass);backdrop-filter:blur(18px) saturate(1.3);border:1px solid var(--glass-edge);box-shadow:var(--shadow-overlay);color:rgb(var(--ink))'
  const name = document.createElement('p')
  name.textContent = 'ADAM-1 Enhanced'
  name.style.cssText = 'font-size:34px;font-weight:600;margin:0 0 20px;color:rgb(var(--brand))'
  const finding = document.createElement('p')
  finding.textContent = document.querySelector('h1').textContent
  finding.style.cssText = 'font-size:64px;line-height:1.08;font-weight:600;letter-spacing:-.02em;margin:0;text-wrap:balance'
  const about = document.createElement('p')
  about.textContent = 'Gut bacteria, health records and Alzheimer’s'
  about.style.cssText = 'font-size:30px;margin:24px 0 0;color:rgb(var(--muted))'
  slide.append(name, finding, about)
  document.body.replaceChildren(tissue, slide)
})
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: join(import.meta.dirname, '../public/share.png') })
await browser.close()
