// What search engines and link previews read, which no page test sees.
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const html = read('index.html')
const meta = name => html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]+)"`))?.[1]

describe('robots.txt', () => {
  const blocked = read('public/robots.txt').split('\n').filter(line => line.startsWith('Disallow:')).map(line => line.slice(9).trim())
  const matches = address => blocked.some(rule => new RegExp(`^${rule.replace(/[.?+]/g, '\\$&').replaceAll('*', '.*')}`).test(address))

  it.each(['/patients?participant=CH1-011', '/patients?q=CH&participant=CH1-011', '/patients/compare?ids=CH1-011,CH1-173', '/reports?sample=FB100', '/assistant?sample=FB100'])(
    'keeps one person\'s record out of search engines: %s', address => expect(matches(address)).toBe(true))
  it.each(['/overview', '/patients', '/evidence/reliability', '/glossary', '/assets/index.js'])(
    'leaves pages open: %s', address => expect(matches(address)).toBe(false))
})

describe('link preview', () => {
  it('describes the site in plain words, without naming its tools', () => {
    for (const text of [meta('description'), meta('og:description')]) {
      expect(text.length).toBeGreaterThan(60)
      expect(text.length).toBeLessThan(160)
      expect(text).not.toMatch(/FastAPI|React|PostgreSQL|advanced|AI-powered/i)
    }
    expect(meta('og:title')).toMatch(/ADAM-1/)
  })

  it('has a picture of the size the tags promise', () => {
    const file = new URL(`../public${new URL(meta('og:image')).pathname}`, import.meta.url)
    expect(existsSync(file)).toBe(true)
    const png = readFileSync(file)
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(meta('og:image:width')), Number(meta('og:image:height'))])
    expect(png.length).toBeLessThan(300_000)
    expect(meta('og:image:alt')).toBeTruthy()
    expect(meta('twitter:card')).toBe('summary_large_image')
  })
})
