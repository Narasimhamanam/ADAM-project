const token = name => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        ground: token('ground'), surface: token('surface'), soft: token('soft'), ink: token('ink'), muted: token('muted'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        brand: token('brand'), 'on-brand': token('on-brand'), case: token('case'), control: token('control'), unsure: token('unsure'),
      },
      fontFamily: {
        sans: ['Instrument Sans', 'Instrument Sans Fallback', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      fontSize: { xs: ['.8125rem', '1.45'], sm: ['.875rem', '1.45'], lg: ['1.125rem', '1.5'], xl: ['1.25rem', '1.3'], '2xl': ['1.75rem', '1.15'], figure: ['2rem', '1.1'], finding: ['clamp(2rem, 4.6vw, 3.25rem)', '1.06'] },
      borderRadius: { md: '6px', lg: '10px', xl: '16px', '2xl': '20px', glass: '14px' },
      boxShadow: { raised: 'var(--shadow-raised)', overlay: 'var(--shadow-overlay)' },
      screens: { '3xl': '1920px' },
    },
  },
}
