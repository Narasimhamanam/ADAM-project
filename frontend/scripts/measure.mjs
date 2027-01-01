/**
 * Measure the production build with Lighthouse (mobile) and print medians.
 *
 *   npm run build
 *   node scripts/measure.mjs --runs 3 --out /tmp/result.json     # needs the API on port 8000
 *   node scripts/measure.mjs --pages overview --check            # fail if a budget is broken
 *
 * Serves dist/ with Brotli, as a static host does, and proxies /api to API_URL with a fixed delay.
 * These are lab results for this machine, not for the deployed site.
 */
import { spawn } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { parseArgs } from 'node:util'
import { createBrotliCompress } from 'node:zlib'

const LIGHTHOUSE = 'lighthouse@13.9.1' // pinned, so results stay comparable
// A local API can answer before the first paint, which hides layout shift that real visitors see.
const API_DELAY_MS = 300
const root = join(import.meta.dirname, '..')
const dist = join(root, 'dist')
const api = new URL(process.env.API_URL || 'http://127.0.0.1:8000')
const { values: options } = parseArgs({ options: {
  pages: { type: 'string', default: 'overview,patients,evidence/medicines,analyze' },
  runs: { type: 'string', default: '1' },
  out: { type: 'string' },
  check: { type: 'boolean', default: false },
} })

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' }
const server = createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const upstream = request({ hostname: api.hostname, port: api.port, path: req.url, method: req.method, headers: req.headers }, reply => {
      setTimeout(() => {
        res.writeHead(reply.statusCode, reply.headers)
        reply.pipe(res)
      }, API_DELAY_MS)
    })
    upstream.on('error', () => res.writeHead(502).end())
    req.pipe(upstream)
    return
  }
  let file = join(dist, normalize(decodeURIComponent(req.url.split('?')[0])))
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'content-encoding': 'br' })
  createReadStream(file).pipe(createBrotliCompress()).pipe(res)
})

function audit(url) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['--yes', LIGHTHOUSE, url, '--quiet', '--output=json', '--chrome-flags=--headless --no-sandbox'], { cwd: root })
    let json = '', errors = ''
    child.stdout.on('data', chunk => { json += chunk })
    child.stderr.on('data', chunk => { errors += chunk })
    child.on('error', reject)
    child.on('close', code => code ? reject(new Error(errors)) : resolve(JSON.parse(json)))
  })
}

const metrics = {
  performance: r => r.categories.performance.score * 100,
  accessibility: r => r.categories.accessibility.score * 100,
  bestPractices: r => r.categories['best-practices'].score * 100,
  seo: r => r.categories.seo.score * 100,
  firstContentMs: r => r.audits['first-contentful-paint'].numericValue,
  largestContentMs: r => r.audits['largest-contentful-paint'].numericValue,
  layoutShift: r => r.audits['cumulative-layout-shift'].numericValue,
  downloadKb: r => r.audits['total-byte-weight'].numericValue / 1024,
}
const median = list => {
  const sorted = list.toSorted((a, b) => a - b), half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const runs = Number(options.runs), results = {}
try {
  if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/ is missing. Run "npm run build" first.')
  const health = await fetch(new URL('/health', api)).catch(() => null)
  if (!health?.ok) throw new Error(`No API at ${api.origin}. Start the backend first.`)
  for (const page of options.pages.split(',')) {
    const reports = []
    for (let run = 0; run < runs; run++) reports.push(await audit(`http://127.0.0.1:${server.address().port}/${page}`))
    results[page] = Object.fromEntries(Object.entries(metrics).map(([name, read]) =>
      [name, Number(median(reports.map(read)).toFixed(name === 'layoutShift' ? 3 : 0))]))
  }
} finally { server.close(); server.closeAllConnections() }

console.table(results)
if (options.out) writeFileSync(options.out, JSON.stringify({ lighthouse: LIGHTHOUSE, apiDelayMs: API_DELAY_MS, runs, results }, null, 2) + '\n')
if (options.check) {
  const { minimum, maximum } = JSON.parse(readFileSync(join(root, 'performance-budget.json')))
  const broken = Object.entries(results).flatMap(([page, r]) => [
    ...Object.entries(minimum).filter(([name, limit]) => r[name] < limit).map(([name, limit]) => `${page}: ${name} is ${r[name]}, minimum ${limit}`),
    ...Object.entries(maximum).filter(([name, limit]) => r[name] > limit).map(([name, limit]) => `${page}: ${name} is ${r[name]}, maximum ${limit}`),
  ])
  if (broken.length) { console.error('Budget broken:\n' + broken.join('\n')); process.exitCode = 1 } else console.log('All budgets met.')
}
