/**
 * Open every page in Firefox or in WebKit, the engine Safari uses, at phone to wide-screen widths.
 * Talks to geckodriver or WebKitWebDriver directly, so nothing has to be installed from npm.
 *
 *   geckodriver --port 4444 &          node scripts/check_browsers.mjs firefox
 *   xvfb-run WebKitWebDriver -p 4445 & node scripts/check_browsers.mjs webkit
 *
 * WebKitGTK is not Safari. It shares the engine, but not Apple's fonts, keyboard or scrolling.
 */
import { PAGES } from './pages.mjs'

const origin = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const WIDTHS = [320, 390, 768, 1440, 2560]
const engine = process.argv[2]
const SETUP = {
  firefox: { port: 4444, ask: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], ...(process.env.FIREFOX_PATH && { binary: process.env.FIREFOX_PATH }) } } },
  webkit: { port: 4445, ask: { 'webkitgtk:browserOptions': { binary: process.env.MINIBROWSER_PATH || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } },
}[engine]
if (!SETUP) throw new Error('Say which browser to use: firefox or webkit.')

const call = async (path, body, method = body ? 'POST' : 'GET') => {
  const reply = await fetch(`http://127.0.0.1:${SETUP.port}${path}`, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const { value } = await reply.json()
  if (!reply.ok) throw new Error(`${value.error}: ${value.message}`)
  return value
}
const { sessionId, capabilities } = await call('/session', { capabilities: { alwaysMatch: SETUP.ask } })
const session = `/session/${sessionId}`

/** Runs in the browser. Each width is a frame of that width, because windows cannot be made as narrow as a phone. */
function look(path, width, done) {
  const problems = []
  const frame = document.createElement('iframe')
  frame.style.cssText = `width:${width}px;height:900px;border:0`
  const finish = () => { frame.remove(); done(problems) }
  const started = Date.now()
  document.body.append(frame)
  const site = frame.contentWindow
  frame.src = path
  const watch = () => {
    const page = frame.contentWindow
    if (page && page !== watch.seen) { watch.seen = page; page.addEventListener('error', event => problems.push(`error: ${event.message}`)); page.addEventListener('unhandledrejection', event => problems.push(`error: ${event.reason?.message ?? event.reason}`)) }
    const main = frame.contentDocument?.querySelector('main')
    const ready = main?.querySelector('h1') && !main.querySelector('.placeholder, [aria-label="Loading page"]')
    if (!ready && Date.now() - started < 30000) return setTimeout(watch, 50)
    setTimeout(() => {
      if (!ready) problems.push('did not finish loading')
      else {
        const root = frame.contentDocument.documentElement
        if (main.querySelectorAll('h1').length !== 1) problems.push(`${main.querySelectorAll('h1').length} first-level headings`)
        if (root.scrollWidth > width) problems.push(`scrolls sideways by ${root.scrollWidth - width} px: ${[...main.querySelectorAll('*')].filter(element => element.getBoundingClientRect().right > width + 1 && !element.closest('.table-wrap, .tabs, .raw')).slice(0, 3).map(element => `${element.tagName}.${element.className}`).join(', ')}`)
        if (!page.getComputedStyle(main).fontFamily.includes('Instrument')) problems.push('styles are missing')
      }
      finish()
    }, 400)
  }
  setTimeout(watch, 50)
  return site
}

let count = 0
try {
  await call(`${session}/timeouts`, { script: 60_000 })
  await call(`${session}/url`, { url: `${origin}/no-such-page` })
  for (const path of PAGES) {
    const found = await call(`${session}/execute/async`, {
      script: `const done = arguments[arguments.length - 1]; const look = ${look};
        document.body.innerHTML = '';
        Promise.all(${JSON.stringify(WIDTHS)}.map(width => new Promise(resolve => look(arguments[0], width, list => resolve(list.map(text => width + ' px: ' + text)))))).then(lists => done(lists.flat()))`,
      args: [path],
    })
    for (const text of new Set(found)) { count++; console.log(`${path} at ${text}`) }
  }
} finally { await call(session, undefined, 'DELETE').catch(() => {}) }
console.log(`${capabilities.browserName} ${capabilities.browserVersion}: ${PAGES.length} pages at ${WIDTHS.length} widths, ${count} problems.`)
process.exitCode = count ? 1 : 0
