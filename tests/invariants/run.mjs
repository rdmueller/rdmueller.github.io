#!/usr/bin/env node
/**
 * Runs all site invariants against a directory.
 *
 *   node tests/invariants/run.mjs [siteDir] [--prune] [--init INV-xx]
 *
 * --prune       removes fixed pages from the baselines (never adds any)
 * --init ID     writes the first baseline of a new invariant; refuses if one exists
 *
 * New violations cannot be accepted by a flag. Fix the page, or — for a new
 * invariant only — create its baseline once with --init.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { listPages, readPage } from '../lib/site.mjs'
import { ratchet, violationsOf, report } from './ratchet.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CHECKS_DIR = path.join(HERE, 'checks')
const BASELINE_DIR = path.join(HERE, 'baseline')

const args = process.argv.slice(2)
const prune = args.includes('--prune')
const initId = args.includes('--init') ? args[args.indexOf('--init') + 1] : null
const siteDir = path.resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--init') || '.')

const baselineFile = (id) => path.join(BASELINE_DIR, `${id}.json`)
const readBaseline = (id) =>
  fs.existsSync(baselineFile(id)) ? JSON.parse(fs.readFileSync(baselineFile(id), 'utf-8')) : null
const writeBaseline = (id, pages) =>
  fs.writeFileSync(baselineFile(id), JSON.stringify([...pages].sort(), null, 2) + '\n', 'utf-8')

async function loadChecks() {
  const files = fs.readdirSync(CHECKS_DIR).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs')).sort()
  return Promise.all(files.map(async (f) => (await import(pathToFileURL(path.join(CHECKS_DIR, f)))).default))
}

const pages = listPages(siteDir).map((p) => readPage(siteDir, p))
const output = []
let failed = false

for (const check of await loadChecks()) {
  const violations = violationsOf(check, pages)
  const violating = violations.map((v) => v.page)
  let baseline = readBaseline(check.id)

  if (initId === check.id) {
    if (baseline) {
      output.push(`${check.id}: baseline exists already — --init refused.`)
      failed = true
      continue
    }
    writeBaseline(check.id, violating)
    baseline = violating
    output.push(`${check.id}: baseline created with ${violating.length} page(s).`)
  }
  if (!baseline) {
    output.push(`${check.id} FAILED — no baseline. Create it once: npm run check -- --init ${check.id}`)
    failed = true
    continue
  }

  let result = ratchet(violating, baseline)
  if (prune && result.fixed.length) {
    writeBaseline(check.id, baseline.filter((page) => !result.fixed.includes(page)))
    output.push(`${check.id}: removed ${result.fixed.length} fixed page(s) from the baseline.`)
    result = { ...result, fixed: [], ok: result.added.length === 0 }
  }

  if (result.ok) {
    output.push(`${check.id} ok — ${check.title} (${violating.length} known violation(s) left)`)
  } else {
    output.push(report(check, violations, result))
    failed = true
  }
}

const text = output.join('\n')
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Site invariants\n\n\`\`\`\n${text}\n\`\`\`\n`)
}
process.exit(failed ? 1 : 0)
