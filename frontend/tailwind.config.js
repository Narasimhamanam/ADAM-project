const token = name => `rgb(var(--${name}) / <alpha-value>)`
const all = (value, steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) => Object.fromEntries(steps.map(step => [step, value]))

// Until each page moves to the new components (phase 3), its old colour names point at the new tokens.
const legacy = {
  surface: {
    50: token('ink'), 100: token('ink'), 200: token('ink'), 300: token('muted'), 400: token('muted'), 500: token('muted'),
    600: token('line-strong'), 700: token('line'), 800: token('soft'), 850: token('soft'), 900: token('surface'), 950: token('ground'),
  },
  ...Object.fromEntries(['primary', 'accent', 'teal', 'sky', 'purple', 'violet', 'cyan', 'info'].map(name => [name, all(token('brand'))])),
  ...Object.fromEntries(['emerald', 'green', 'success', 'blue', 'indigo'].map(name => [name, all(token('control'))])),
  ...Object.fromEntries(['rose', 'red', 'danger'].map(name => [name, all(token('case'))])),
  ...Object.fromEntries(['amber', 'yellow', 'orange', 'warning'].map(name => [name, all(token('unsure'))])),
  slate: { 100: token('soft'), 200: token('line'), 300: token('line'), 500: token('muted'), 600: token('muted'), 700: token('ink'), 800: token('ink'), 900: token('ink') },
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        ground: token('ground'), surface: { DEFAULT: token('surface'), ...legacy.surface }, soft: token('soft'), ink: token('ink'), muted: token('muted'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        brand: token('brand'), 'on-brand': token('on-brand'), case: token('case'), control: token('control'), unsure: token('unsure'),
        ...Object.fromEntries(Object.entries(legacy).filter(([name]) => name !== 'surface')),
      },
      textColor: { white: token('on-brand') },
      fontFamily: {
        sans: ['Instrument Sans', 'Instrument Sans Fallback', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      fontSize: { '2xs': '.8125rem', xs: ['.8125rem', '1.45'], sm: ['.875rem', '1.45'], lg: ['1.125rem', '1.5'], xl: ['1.25rem', '1.3'], '2xl': ['1.75rem', '1.15'], figure: ['2rem', '1.1'], finding: ['clamp(2rem, 4.6vw, 3.25rem)', '1.06'] },
      borderRadius: { md: '6px', lg: '10px', xl: '16px', '2xl': '20px', glass: '14px' },
      boxShadow: { raised: 'var(--shadow-raised)', overlay: 'var(--shadow-overlay)' },
      screens: { '3xl': '1920px' },
    },
  },
}
