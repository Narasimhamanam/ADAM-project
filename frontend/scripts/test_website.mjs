/**
 * Use the site the way a visitor does, against the real API.
 * AIRA_BROWSER_CASE: 'unavailable' when the server has no paper index, 'snapshot' when it has the test one.
 */
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer'

const origin = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const evidence = process.env.AIRA_BROWSER_CASE || 'unavailable'
assert.ok(['unavailable', 'snapshot'].includes(evidence))
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })

const shows = (page, text, where = 'main') => page.waitForFunction((text, where) => document.querySelector(where)?.innerText.includes(text), {}, text, where)
const press = (page, name, role = 'button') => page.locator(`::-p-aria([name="${name}"][role="${role}"])`).click()
const ask = async (page, question) => { await page.locator('textarea[aria-label="Your question"]').fill(question); await page.keyboard.press('Enter') }

const journeys = {
  async 'search, read a term and come back, by keyboard'(page) {
    await page.goto(origin + '/overview')
    await page.waitForSelector('.finding')
    await page.focus('.term')
    await page.keyboard.press('Enter')
    await page.waitForSelector('.term-meaning:popover-open')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector(':popover-open') && document.activeElement.className === 'term')
    const search = async text => {
      await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control')
      await page.waitForFunction(() => document.activeElement.matches('dialog[open] input'))
      await page.keyboard.type(text)
    }
    await search('never mind')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('dialog') && document.activeElement.className === 'term')
    await search('FB100')
    await page.waitForFunction(() => document.querySelector('[cmdk-item][aria-selected=true]')?.innerText.startsWith('FB100'))
    await page.keyboard.press('Enter')
    await shows(page, 'Day', '.visit-detail')
    assert.match(page.url(), /participant=.+&visit=FB100$/)
    await search('calibration')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#calibration')
    await page.waitForFunction(() => { const { top } = document.getElementById('calibration').getBoundingClientRect(); return top > 0 && top < innerHeight })
    await page.goBack()
    await page.waitForSelector('.visit-detail')
  },
  async 'on a phone, every tab stop can be seen'(page) {
    await page.setViewport({ width: 390, height: 700, hasTouch: true, isMobile: true })
    for (const path of ['/overview', '/patients', '/patients?participant=CH1-011', '/evidence/reliability', '/assistant']) {
      await page.goto(origin + path, { waitUntil: 'networkidle0' })
      await page.evaluate(() => document.activeElement.blur())
      const hidden = []
      for (let stop = 0; stop < 45; stop++) {
        await page.keyboard.press('Tab')
        await new Promise(resolve => setTimeout(resolve, 30))
        const state = await page.evaluate(() => {
          const element = document.activeElement
          if (element === document.body || element.dataset.seen) return 'end'
          element.dataset.seen = 1
          const { left, right, top, bottom } = element.getBoundingClientRect()
          const at = (x, y) => { const found = document.elementFromPoint(x, y); return found && (element.contains(found) || found.contains(element) || found.closest('label')?.contains(element)) }
          const across = [.1, .5, .9].map(part => left + (right - left) * part), down = Math.min(Math.max((top + bottom) / 2, 4), innerHeight - 4)
          return across.some(x => at(x, down)) ? '' : `${element.tagName} ${element.getAttribute('aria-label') ?? element.innerText?.slice(0, 40)} at ${Math.round(top)}`
        })
        if (state === 'end') break
        if (state) hidden.push(state)
      }
      assert.deepEqual(hidden, [], path)
    }
  },
  async 'on a phone, the question stays above the keyboard'(page) {
    await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true })
    await page.goto(origin + '/assistant')
    await page.waitForSelector('.tab-bar a')
    await page.tap('.composer textarea')
    await page.waitForFunction(() => !document.querySelector('.tab-bar').checkVisibility())
    await page.setViewport({ width: 390, height: 480, hasTouch: true, isMobile: true }) // what opening the keyboard does
    await page.waitForFunction(() => { const { top, bottom } = document.querySelector('.composer-row').getBoundingClientRect(); return top > 0 && bottom <= innerHeight })
    await page.evaluate(() => document.activeElement.blur())
    await page.waitForFunction(() => document.querySelector('.tab-bar').checkVisibility())
  },
  async 'find a participant from Overview by keyboard'(page) {
    await page.goto(origin + '/overview')
    await page.locator('main [role=combobox]').click()
    await page.keyboard.type('CH1-011')
    await page.waitForSelector('[role=option]')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await shows(page, 'A record of the past, not a forecast')
    assert.equal(await page.$$eval('.visit-list li', items => items.length), 12)
  },
  async 'choose a visit, then hide the later ones'(page) {
    await page.goto(origin + '/patients?participant=CH1-011')
    await page.locator('.visit-list li:first-child a').click()
    await page.waitForFunction(() => new URLSearchParams(location.search).has('visit'))
    await shows(page, 'Day 0, sample')
    await page.locator('::-p-text(Show the history up to a certain day)').click()
    await page.locator('::-p-aria(Last day to include)').fill('59')
    await press(page, 'Apply')
    await shows(page, '9 later visits are hidden.')
    const response = await page.evaluate(() => fetch('/api/trajectory/subjects/CH1-011?include_shap=false&max_horizon_day=-100000').then(async reply => ({ status: reply.status, body: await reply.json() })))
    assert.equal(response.status, 422)
    assert.match(response.body.detail, /at or before/i)
  },
  async 'change one value, and practise with a made-up timeline'(page) {
    await page.goto(origin + '/patients?participant=CH1-011&tab=what-if')
    await press(page, 'See the new scores')
    await shows(page, 'Medicines left out')
    const practice = '.practice'
    const table = () => page.$eval(`${practice} tbody`, body => body.innerText)
    const before = await table()
    await page.select(`${practice} select`, 'shift')
    assert.notEqual(await table(), before)
    assert.match(await page.$eval(`${practice} dl`, list => list.innerText), /Not reported/)
  },
  async 'switch reports, and ask for one that does not exist'(page) {
    await page.goto(origin + '/reports')
    await page.waitForSelector('.examples a')
    for (const id of await page.$$eval('.examples a', links => links.slice(0, 2).map(link => link.textContent))) {
      await page.locator('main [role=combobox]').fill(id)
      await page.keyboard.press('Enter')
      await shows(page, `Sample ${id}`, '.report')
      await page.waitForFunction(() => /\d%/.test(document.querySelector('.report table')?.innerText))
    }
    await page.goto(origin + '/reports?sample=NOPE1')
    await shows(page, 'There is no sample called NOPE1', '[role=alert]')
  },
  async 'run the workflow'(page) {
    await page.goto(origin + '/analyze?sample=FB100')
    await page.waitForSelector('select')
    assert.equal(await page.$eval('select', select => select.value), 'adam_workflow')
    await press(page, 'Run')
    await shows(page, 'What moved this score', '[aria-label=Result]')
    await shows(page, 'No language model was used', '[aria-label=Result]')
  },
  async 'ask AIRA'(page) {
    await page.goto(origin + '/assistant')
    await ask(page, 'butyrate')
    await shows(page, 'Answer ready.', '.progress')
    const answer = await page.$eval('.answer', element => element.innerText)
    const citations = await page.$$eval('.source a', links => links.map(link => link.href))
    if (evidence === 'snapshot') {
      assert.match(answer, /Searched saved index smoke-synthetic-v1: 1 papers, 2 passages\./)
      assert.deepEqual(citations, ['https://pubmed.ncbi.nlm.nih.gov/999000001/'])
    } else {
      assert.match(answer, /production evidence index is unavailable/i)
      assert.deepEqual(citations, [])
    }
    await page.reload()
    await page.waitForSelector('.answer')
    assert.equal(await page.$eval('.answer', element => element.innerText), answer, 'the conversation survives a reload')
  },
  async 'a busy AIRA says when to try again'(page) {
    await page.setRequestInterception(true)
    page.on('request', request => request.url().endsWith('/ai/answers/stream')
      ? request.respond({ status: 429, contentType: 'application/json', body: JSON.stringify({ detail: 'Too many requests. Try again in 20 seconds.' }) })
      : request.continue())
    await page.goto(origin + '/assistant')
    await ask(page, 'butyrate')
    await shows(page, 'Try again in 20 seconds.')
  },
  async 'links in older answers and papers still work'(page) {
    await page.goto(origin + '/research?tab=benchmarks')
    await shows(page, 'Why do scores differ?')
    await page.goto(origin + '/research?tab=linkage')
    await shows(page, 'Duplicate sample ID rows')
    const icon = await page.evaluate(() => fetch(document.querySelector('link[rel=icon]').href).then(reply => reply.headers.get('content-type')))
    assert.match(icon, /^image\/svg/)
  },
}

let failed = 0
await Promise.all(Object.entries(journeys).map(async ([name, journey]) => {
  let context
  try {
    context = await browser.createBrowserContext()
    const page = await context.newPage()
    page.setDefaultTimeout(30_000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await journey(page)
    assert.deepEqual(errors, [])
    console.log(`passed  ${name}`)
  } catch (error) { failed++; console.log(`FAILED  ${name}\n${error.stack}`) } finally { await context?.close().catch(() => {}) }
}))
await browser.close()
process.exitCode = failed ? 1 : 0
