#!/usr/bin/env node
/**
 * INV-03 in a real browser: loads every page and records each host it asks
 * for. Requests that leave the site are refused, so the run contacts nobody.
 *
 *   node tests/invariants/browser.mjs [siteDir]
 *
 * It shares the baseline of the markup check (baseline/INV-03.json). A page
 * outside it that asks for a host off the allow-list fails the run.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { listPages, readPage } from '../lib/site.mjs'
import { serve } from '../lib/serve.mjs'
import { notAllowed, readAllowedHosts } from './hosts.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))

/** @returns {Promise<Map<string, string[]>>} page → hosts it asked for, sorted */
export async function hostsContacted(siteDir, { workers = 4 } = {}) {
  const { chromium } = await import('playwright')
  const root = path.resolve(siteDir)
  const server = await serve(root)
  const origin = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  // A redirect stub navigates away; the page it leads to is checked itself.
  const queue = listPages(root).filter((page) => !readPage(root, page).isRedirect)
  const result = new Map()

  const worker = async () => {
    for (let page = queue.shift(); page; page = queue.shift()) {
      const hosts = new Set()
      const context = await browser.newContext({ reducedMotion: 'reduce' })
      await context.route((url) => url.origin !== origin && /^https?:$/.test(url.protocol), (route) => {
        hosts.add(new URL(route.request().url()).hostname.toLowerCase())
        return route.abort()
      })
      const tab = await context.newPage()
      try {
        await tab.goto(`${origin}/${page}`, { waitUntil: 'load', timeout: 30000 })
        // Lazy images count: a reader who scrolls loads them without consenting to anything.
        await tab.evaluate(() => document.querySelectorAll('[loading="lazy"]').forEach((el) => (el.loading = 'eager')))
        await tab.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
      } catch (error) {
        hosts.add(`(page failed to load: ${error.message.split('\n')[0]})`)
      }
      await context.close()
      result.set(page, [...hosts].sort())
    }
  }
  await Promise.all(Array.from({ length: workers }, worker))
  await browser.close()
  server.close()
  return result
}

async function main(siteDir = '.') {
  const allowed = readAllowedHosts()
  const baselineFile = path.join(HERE, 'baseline', 'INV-03.json')
  const baseline = new Set(fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf-8')) : [])
  const contacted = await hostsContacted(siteDir)
  if (!contacted.size) throw new Error(`no pages found in ${siteDir}`)

  const lines = []
  for (const [page, hosts] of [...contacted].sort()) {
    const foreign = notAllowed(hosts, allowed)
    if (foreign.length && !baseline.has(page)) lines.push(`    ${page}: asks for ${foreign.join(', ')}`)
  }
  const seen = new Set([...contacted.values()].flat())
  const text = lines.length
    ? ['INV-03 FAILED in the browser — pages ask for hosts the privacy policy does not name:', ...lines,
        '  How to fix: serve the file from this site, or load it only after a click.'].join('\n')
    : `INV-03 ok in the browser — ${contacted.size} pages loaded, hosts asked for: ${[...seen].sort().join(', ') || 'none'}`
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Hosts contacted\n\n\`\`\`\n${text}\n\`\`\`\n`)
  }
  return lines.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(await main(process.argv[2]))
  } catch (error) {
    console.error(`hosts: ${error.message}`)
    process.exit(2)
  }
}
