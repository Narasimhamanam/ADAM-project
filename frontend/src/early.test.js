// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { beforeAll, describe, expect, it } from 'vitest'

describe('the built HTML asks for a page\'s files at once', () => {
  let list, files
  beforeAll(async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'adam-build-'))
    await build({ root: join(import.meta.dirname, '..'), logLevel: 'error', build: { outDir, emptyOutDir: true } })
    files = readdirSync(join(outDir, 'assets'))
    list = JSON.parse(readFileSync(join(outDir, 'index.html'), 'utf8').match(/id="early-files">(.+?)<\/script>/)?.[1] ?? 'null')
  }, 60_000)
  const named = path => list.pages[path].map(index => list.files[index])

  it('for every page', async () => {
    const source = readFileSync(join(import.meta.dirname, 'pages/index.js'), 'utf8')
    expect(Object.keys(list.pages).sort()).toEqual([...source.matchAll(/^ {2}'(\/[^']+)': page\(/gm)].map(([, path]) => path).sort())
  })

  it('with the recorded results that page waits for', () => {
    expect(named('/evidence/medicines').some(name => name.startsWith('Medicines-'))).toBe(true)
    expect(named('/evidence/medicines').some(name => name.startsWith('causal-'))).toBe(true)
    expect(named('/overview').some(name => name.startsWith('causal-'))).toBe(false)
  })

  it('and only files that exist', () => {
    expect(list.files.filter(name => !files.includes(name))).toEqual([])
  })
})
