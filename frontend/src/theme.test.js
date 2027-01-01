// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)?.[1]
const root = document.documentElement
let prefersDark, systemChanged

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  delete root.dataset.theme
  prefersDark = false
  vi.stubGlobal('matchMedia', () => ({ get matches() { return prefersDark }, addEventListener: (_, run) => { systemChanged = run } }))
})

describe('before the first paint', () => {
  const firstPaint = () => { new Function(script)(); return root.dataset.theme }

  it('follows the system when nothing was chosen', () => {
    expect(firstPaint()).toBe('light')
    prefersDark = true
    expect(firstPaint()).toBe('dark')
  })

  it('uses the saved choice, whatever the system says', () => {
    prefersDark = true
    localStorage.setItem('adam-theme', 'light')
    expect(firstPaint()).toBe('light')
  })

  it('keeps dark for people who chose it in the earlier version', () => {
    localStorage.setItem('adam_theme', 'dark')
    expect(firstPaint()).toBe('dark')
  })
})

describe('theme choice', () => {
  it('applies and remembers a choice', async () => {
    const { theme } = await import('./theme')
    expect(theme.choice()).toBe('system')
    theme.choose('dark')
    expect(root.dataset.theme).toBe('dark')
    expect(localStorage.getItem('adam-theme')).toBe('dark')
  })

  it('returns to following the system, including later changes', async () => {
    const { theme } = await import('./theme')
    theme.choose('dark')
    theme.choose('system')
    expect(root.dataset.theme).toBe('light')
    prefersDark = true
    systemChanged()
    expect(root.dataset.theme).toBe('dark')
  })
})
