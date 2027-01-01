import assert from 'node:assert/strict'
import puppeteer from 'puppeteer'

const origin = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const evidenceCase = process.env.AIRA_BROWSER_CASE || 'unavailable'
assert.ok(['unavailable', 'snapshot'].includes(evidenceCase))
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + '/reports')
  await page.waitForFunction(() => document.querySelectorAll('form button[type="button"]').length >= 2)
  const ids = await page.$$eval('form button[type="button"]', buttons => buttons.slice(0, 2).map(b => b.textContent))
  for (const id of ids) {
    await page.$eval('form input', (input) => input.select())
    await page.type('form input', id)
    await page.keyboard.press('Enter')
    await page.waitForFunction(id => document.querySelector('[aria-live] h2')?.textContent.startsWith('Sample ' + id + ' ·'), {}, id)
  }
  await page.goto(origin + '/reports?sample=NOPE1')
  await page.waitForFunction(() => document.querySelector('[aria-live]')?.textContent === 'Record not found.')
  const icon = await page.evaluate(async () => {
    const response = await fetch(document.querySelector('link[rel="icon"]').href)
    return response.headers.get('content-type')
  })
  assert.match(icon, /^image\/svg/)
  await page.goto(origin + '/analyze')
  assert.equal(await page.$$eval('select', els => els[1].value), 'adam_workflow')
  await page.goto(origin + '/assistant')
  await page.waitForSelector('textarea[aria-label="Research question"], input[aria-label="Research question"]')
  const inputSelector = await page.$('textarea[aria-label="Research question"]') ? 'textarea[aria-label="Research question"]' : 'input[aria-label="Research question"]'
  await page.type(inputSelector, 'butyrate')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('.chat-log [aria-live]')?.textContent === 'Answer ready.')
  const reply = await page.$eval('.chat-log .bubble:last-of-type', el => ({
    text: el.textContent,
    citations: [...el.querySelectorAll('a[href^="https://pubmed.ncbi.nlm.nih.gov/"]')].map(a => a.href),
  }))
  if (evidenceCase === 'snapshot') {
    assert.match(reply.text, /Evidence index smoke-synthetic-v1 · 1 documents · 2 chunks/)
    assert.deepEqual(reply.citations, ['https://pubmed.ncbi.nlm.nih.gov/999000001/'])
  } else {
    assert.match(reply.text, /production evidence index is unavailable/i)
    assert.equal(reply.citations.length, 0)
  }
  await page.goto(origin + '/research?tab=linkage')
  await page.waitForFunction(() => document.body.innerText.includes('Duplicate sample ID rows'))
  // A throttled visitor is told to wait, not that the evidence service is broken.
  await page.setRequestInterception(true)
  page.on('request', request => request.url().endsWith('/ai/answers/stream')
    ? request.respond({ status: 429, contentType: 'application/json', body: JSON.stringify({ detail: 'Too many requests. Try again in 20 seconds.' }) })
    : request.continue())
  await page.goto(origin + '/assistant')
  await page.waitForSelector(inputSelector)
  await page.type(inputSelector, 'butyrate')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('.chat-log')?.textContent.includes('Try again in 20 seconds.'), { timeout: 10000 })
  assert.deepEqual(errors, [])
  console.log('Report switch, Studio default, AIRA ' + evidenceCase + ' path and integrity panel passed.')
} finally { await browser.close() }
