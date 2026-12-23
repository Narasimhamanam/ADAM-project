import assert from 'node:assert/strict'
import puppeteer from 'puppeteer'

const origin = process.env.WEBSITE_URL || 'http://127.0.0.1:3000'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({ width: 360, height: 820 })
  await page.goto(origin + '/patients')
  const button = await page.waitForSelector('::-p-text(Research Twin Lab)')
  await button.click()
  await page.waitForFunction(() => document.body.innerText.includes('Digital twin scenario lab'))
  const lab = await page.$('section[aria-labelledby]:has(select)')
  assert(lab, 'Scenario lab not mounted')
  const controls = await lab.$$('select')
  assert.equal(controls.length, 3)
  const initial = await lab.$eval('tbody', table => table.innerText)
  await controls[0].select('shift')
  const after = await lab.$eval('tbody', table => table.innerText)
  assert.notEqual(after, initial)
  assert.match(await lab.$eval('dl', node => node.innerText), /Not reported/)
  assert.match(await lab.evaluate(node => node.innerText), /Data review notes, not health alerts/)
  assert.equal(await page.$eval('body', node => node.scrollWidth <= 361), true)
  await (await page.waitForSelector('::-p-text(Longitudinal Timeline)')).click()
  await (await page.waitForSelector('a[href="/research/longitudinal"]')).click()
  await page.waitForFunction(() => location.pathname === '/research/longitudinal')
  await page.waitForSelector('[aria-label="Observed visit history"]', { timeout: 60000 })
  const subject = await page.waitForSelector('[aria-label="Select Subject ID"]')
  await subject.select('CH1-011')
  await page.waitForFunction(() => document.querySelector('[aria-label="Observed visit history"] select')?.options.length === 12)
  const historySelector = '[aria-label="Observed visit history"]'
  await page.select(`${historySelector} select`, '11')
  await page.waitForFunction(selector => document.querySelector(selector)?.innerText.includes('Observed change'), {}, historySelector)
  assert.match(await page.$eval(historySelector, node => node.innerText), /not diagnoses/)
  const emptyCutoff = await page.evaluate(async () => {
    const response = await fetch('/api/trajectory/subjects/CH1-011?include_shap=false&max_horizon_day=-100000')
    return { status: response.status, body: await response.json() }
  })
  assert.equal(emptyCutoff.status, 422)
  assert.match(emptyCutoff.body.detail, /at or before/i)
  assert.deepEqual(errors, [])
  console.log('Research lab scenario and longitudinal navigation passed at mobile width.')
} finally {
  await browser.close()
}
