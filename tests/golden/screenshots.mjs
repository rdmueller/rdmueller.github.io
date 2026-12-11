#!/usr/bin/env node
/**
 * Screenshots of every page, and a pixel comparison of two sets. (Story #238)
 *
 *   node tests/golden/screenshots.mjs shoot <siteDir> <outDir>
 *   node tests/golden/screenshots.mjs diff  <dirA> <dirB> [diffDir]
 *
 * This is a tool for the eye, not a gate: fonts, lazy images and third-party
 * content make pixels unreliable. The gate is the text comparison in cli.mjs.
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { listPages, readPage } from '../lib/site.mjs'

const VIEWPORTS = { desktop: { width: 1200, height: 900 }, mobile: { width: 390, height: 844 } }
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' }

/** A static file server for one directory, on a free port. */
function serve(root) {
  const server = http.createServer((request, response) => {
    let relative
    try {
      relative = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(/^\/+/, '')
    } catch {
      response.writeHead(400).end()
      return
    }
    const file = path.join(root, relative)
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end()
      return
    }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(response)
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

export const shotName = (page, viewport) => `${page.replace(/\.html$/, '').replace(/[^A-Za-z0-9]+/g, '-')}.${viewport}.png`

async function shoot(siteDir, outDir) {
  const { chromium } = await import('playwright')
  const root = path.resolve(siteDir)
  const server = await serve(root)
  const origin = `http://127.0.0.1:${server.address().port}`
  fs.mkdirSync(outDir, { recursive: true })

  const browser = await chromium.launch()
  // A redirect stub navigates away before it can be captured.
  const pages = listPages(root).filter((page) => !readPage(root, page).isRedirect)
  const queue = pages.flatMap((page) => Object.keys(VIEWPORTS).map((viewport) => ({ page, viewport })))
  const total = queue.length
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      // Reduced motion: the fade-in would otherwise leave cards invisible.
      const context = await browser.newContext({ viewport: VIEWPORTS[job.viewport], reducedMotion: 'reduce' })
      const tab = await context.newPage()
      try {
        await tab.goto(`${origin}/${job.page}`, { waitUntil: 'load', timeout: 30000 })
        await tab.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((img) => (img.loading = 'eager')))
        await tab.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
        await tab.screenshot({ path: path.join(outDir, shotName(job.page, job.viewport)), fullPage: true, animations: 'disabled' })
      } catch (error) {
        console.error(`screenshots: ${job.page} (${job.viewport}) failed: ${error.message.split('\n')[0]}`)
      }
      await context.close()
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  await browser.close()
  server.close()
  console.log(`screenshots: ${fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).length} of ${total} written to ${outDir}`)
}

async function diff(dirA, dirB, diffDir) {
  const { PNG } = await import('pngjs')
  const pixelmatch = (await import('pixelmatch')).default
  const shots = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
  const names = shots(dirA)
  const rows = shots(dirB).filter((name) => !names.includes(name)).map((name) => [name, 'new in second set'])
  if (diffDir) fs.mkdirSync(diffDir, { recursive: true })

  for (const name of names) {
    const other = path.join(dirB, name)
    if (!fs.existsSync(other)) {
      rows.push([name, 'missing in second set'])
      continue
    }
    const a = PNG.sync.read(fs.readFileSync(path.join(dirA, name)))
    const b = PNG.sync.read(fs.readFileSync(other))
    if (a.width !== b.width || a.height !== b.height) {
      rows.push([name, `size ${a.width}×${a.height} → ${b.width}×${b.height}`])
      continue
    }
    const out = new PNG({ width: a.width, height: a.height })
    const changed = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 })
    const share = changed / (a.width * a.height)
    if (share > 0.001) {
      rows.push([name, `${(share * 100).toFixed(2)} % of pixels differ`])
      if (diffDir) fs.writeFileSync(path.join(diffDir, name), PNG.sync.write(out))
    }
  }

  const text = rows.length
    ? [`Screenshots: ${rows.length} of ${names.length} differ`, ...rows.map(([name, what]) => `    ${name}: ${what}`)].join('\n')
    : `Screenshots: all ${names.length} match.`
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Screenshots\n\n\`\`\`\n${text}\n\`\`\`\n`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, a, b, c] = process.argv.slice(2)
  if (command === 'shoot' && a && b) await shoot(a, b)
  else if (command === 'diff' && a && b) await diff(a, b, c)
  else {
    console.error('usage: screenshots.mjs shoot <siteDir> <outDir> | diff <dirA> <dirB> [diffDir]')
    process.exit(2)
  }
}
