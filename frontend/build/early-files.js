import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

/**
 * Lists each page's files in the built HTML, so the browser asks for them together with the main script.
 * Otherwise a page opened by its address learns about its own files one round trip later.
 * The list comes from src/pages/index.js: the page's module and the recorded results it waits for.
 */
export default function earlyFiles() {
  let root
  return {
    name: 'early-files',
    apply: 'build',
    configResolved: config => { root = config.root },
    transformIndexHtml: {
      order: 'post',
      handler(_, { bundle, chunk: entry }) {
        const chunks = Object.values(bundle).filter(file => file.type === 'chunk')
        const holding = path => {
          const found = chunks.find(({ moduleIds }) => moduleIds.includes(resolve(root, 'src', path)))
          if (!found) throw new Error(`early-files: src/${path} is not in the build. Does src/pages/index.js still have one page per line?`)
          return found
        }
        const withImports = (chunk, seen = new Set()) => {
          if (!seen.has(chunk.fileName)) { seen.add(chunk.fileName); chunk.imports.forEach(name => bundle[name] && withImports(bundle[name], seen)) }
          return seen
        }
        const already = withImports(entry), files = [], pages = {}
        const source = readFileSync(resolve(root, 'src/pages/index.js'), 'utf8')
        for (const [, path, module, rest] of source.matchAll(/^ {2}'(\/[^']+)': page\(\(\) => import\('\.\/([^']+)'\)(.*)\),$/gm)) {
          const sources = [`pages/${module}.jsx`, ...[...rest.matchAll(/recorded\.(\w+)/g)].map(([, name]) => `data/${name}.json`)]
          const needed = new Set(sources.flatMap(item => [...withImports(holding(item))]).filter(name => !already.has(name)).map(name => basename(name)))
          pages[path] = [...needed].map(name => { if (!files.includes(name)) files.push(name); return files.indexOf(name) })
        }
        return [
          { tag: 'script', attrs: { type: 'application/json', id: 'early-files' }, children: JSON.stringify({ files, pages }), injectTo: 'head' },
          { tag: 'script', injectTo: 'head', children: `(function(){var list=JSON.parse(document.getElementById('early-files').textContent);(list.pages[location.pathname==='/'?'/overview':location.pathname]||[]).forEach(function(index){var link=document.createElement('link');link.rel='modulepreload';link.href='/assets/'+list.files[index];document.head.appendChild(link)})})()` },
        ]
      },
    },
  }
}
