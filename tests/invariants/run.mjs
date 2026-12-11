#!/usr/bin/env node
/**
 * Runs all site invariants against a directory.
 *
 *   node tests/invariants/run.mjs [siteDir] [--prune] [--init INV-xx]
 *                                 [--baseline-may-not-grow <baseRepoDir>]
 *
 * --prune       removes fixed pages from the baselines (never adds any)
 * --init ID     writes the first baseline of a new invariant; refuses if one exists
 * --baseline-may-not-grow DIR
 *               fails if a baseline lists a page that the baseline in DIR
 *               (a checkout of the base revision) does not list
 *
 * New violations cannot be accepted by a flag. Fix the page, or — for a new
 * invariant only — create its baseline once with --init.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { listFiles, listPages, readPage, siteOf } from '../lib/site.mjs'
import { ratchet, violationsOf, report, grown } from './ratchet.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CHECKS_DIR = path.join(HERE, 'checks')
const BASELINE_DIR = path.join(HERE, 'baseline')

function parseArgs(args) {
  const options = { siteDir: '_site', prune: false, init: null, base: null }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--prune') options.prune = true
    else if (args[i] === '--init' || args[i] === '--baseline-may-not-grow') {
      if (args[i + 1] === undefined || args[i + 1].startsWith('--')) throw new Error(`${args[i]} needs a value`)
      options[args[i] === '--init' ? 'init' : 'base'] = args[++i]
    } else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}`)
    else options.siteDir = args[i]
  }
  return options
}

function readBaseline(file) {
  if (!fs.existsSync(file)) return null
  const pages = JSON.parse(fs.readFileSync(file, 'utf-8'))
  if (!Array.isArray(pages) || pages.some((page) => typeof page !== 'string')) {
    throw new Error(`${file} must be a JSON array of page paths`)
  }
  return pages
}

const writeBaseline = (file, pages) => fs.writeFileSync(file, JSON.stringify([...pages].sort(), null, 2) + '\n', 'utf-8')

async function loadChecks() {
  const files = fs.readdirSync(CHECKS_DIR).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs')).sort()
  return Promise.all(files.map(async (f) => (await import(pathToFileURL(path.join(CHECKS_DIR, f)))).default))
}

async function main(args) {
  const options = parseArgs(args)
  const siteDir = path.resolve(options.siteDir)
  const checks = await loadChecks()
  if (options.init && !checks.some((check) => check.id === options.init)) {
    throw new Error(`--init ${options.init}: no such invariant (known: ${checks.map((c) => c.id).join(', ')})`)
  }

  const pages = listPages(siteDir).map((p) => readPage(siteDir, p))
  // An empty directory violates nothing. Pruning against it would wipe the baselines.
  if (!pages.length) throw new Error(`no pages found in ${siteDir}`)

  const site = siteOf(listFiles(siteDir), pages)

  const output = []
  let failed = false
  const fail = (text) => {
    output.push(text)
    failed = true
  }

  for (const check of checks) {
    const file = path.join(BASELINE_DIR, `${check.id}.json`)
    let baseline = readBaseline(file)
    if (!baseline && options.init !== check.id) {
      fail(`${check.id} FAILED — no baseline. Create it once: npm run check -- --init ${check.id}`)
      continue
    }
    if (baseline && options.init === check.id) {
      fail(`${check.id}: baseline exists already — --init refused.`)
      continue
    }
    // A check that needs a browser measures all pages at once, before it judges them.
    // If it cannot, it fails alone: the other invariants still report.
    if (check.prepare) {
      try {
        await check.prepare(siteDir, pages)
      } catch (error) {
        fail(`${check.id} FAILED — the pages could not be measured: ${error.message.split('\n')[0]}\n` +
          '  Is the browser installed? npx playwright install chromium')
        continue
      }
    }
    const violations = violationsOf(check, pages, site)
    const violating = violations.map((v) => v.page)

    if (options.init === check.id) {
      writeBaseline(file, violating)
      baseline = violating
      output.push(`${check.id}: baseline created with ${violating.length} page(s).`)
    }

    if (options.base) {
      const previous = readBaseline(path.join(path.resolve(options.base), path.relative(process.cwd(), file)))
      const gained = grown(baseline, previous)
      if (gained.length) {
        fail(`${check.id} FAILED — the baseline grew by ${gained.length} page(s). A baseline may only shrink:\n` +
          gained.map((page) => `    ${page}`).join('\n'))
        continue
      }
    }

    let result = ratchet(violating, baseline)
    if (options.prune && result.fixed.length) {
      writeBaseline(file, baseline.filter((page) => !result.fixed.includes(page)))
      output.push(`${check.id}: removed ${result.fixed.length} fixed page(s) from the baseline.`)
      result = { ...result, fixed: [], ok: result.added.length === 0 }
    }

    if (result.ok) output.push(`${check.id} ok — ${check.title} (${violating.length} known violation(s) left)`)
    else fail(report(check, violations, result))
  }

  const text = output.join('\n')
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Site invariants\n\n\`\`\`\n${text}\n\`\`\`\n`)
  }
  return failed ? 1 : 0
}

try {
  process.exit(await main(process.argv.slice(2)))
} catch (error) {
  console.error(`invariants: ${error.message}`)
  process.exit(2)
}
