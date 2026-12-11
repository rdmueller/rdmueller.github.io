#!/usr/bin/env node
/**
 * Golden master: record a site, compare another one against the record.
 *
 *   node tests/golden/cli.mjs record  [siteDir] [recordFile]
 *   node tests/golden/cli.mjs compare <recordFile> [siteDir]
 *                                     [--expect "<glob> [<category>] <reason>"]...
 *                                     [--expect-from-git <range>]
 *
 * The record is not committed. The reference is always a git revision:
 * check it out, record it, compare the new state against it. CI does this
 * with the base of the pull request.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { listFiles } from '../lib/site.mjs'
import { recordOf } from './extract.mjs'
import { losses, parseDeclaration, declarationsIn, judge, report } from './diff.mjs'

const DEFAULT_RECORD = '.tmp/golden/base.json'

export function recordSite(siteDir) {
  const files = listFiles(siteDir)
  const pages = {}
  for (const file of files.filter((f) => f.endsWith('.html'))) {
    pages[file] = recordOf(file, fs.readFileSync(path.join(siteDir, file), 'utf-8'))
  }
  return { pages, files }
}

function declarationsFrom(args) {
  const declarations = []
  args.forEach((arg, i) => {
    if (arg === '--expect') declarations.push(parseDeclaration(args[i + 1] || ''))
    if (arg === '--expect-from-git') {
      const messages = execFileSync('git', ['log', '--format=%B', args[i + 1]], { encoding: 'utf-8' })
      declarations.push(...declarationsIn(messages))
    }
  })
  return declarations
}

function positional(args) {
  return args.filter((arg, i) => !arg.startsWith('--') && !['--expect', '--expect-from-git'].includes(args[i - 1]))
}

function main([command, ...args]) {
  const rest = positional(args)

  if (command === 'record') {
    const siteDir = path.resolve(rest[0] || '.')
    const file = path.resolve(rest[1] || DEFAULT_RECORD)
    const record = recordSite(siteDir)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(record), 'utf-8')
    console.log(`golden: recorded ${Object.keys(record.pages).length} pages and ${record.files.length} files to ${file}`)
    return 0
  }

  if (command === 'compare') {
    if (!rest[0]) throw new Error('compare needs a record file')
    const base = JSON.parse(fs.readFileSync(path.resolve(rest[0]), 'utf-8'))
    const next = recordSite(path.resolve(rest[1] || '.'))
    const verdict = judge(losses(base, next), declarationsFrom(args))
    const text = report(verdict)
    console.log(text)
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Golden master\n\n\`\`\`\n${report(verdict, { limit: 3 })}\n\`\`\`\n`)
    }
    return verdict.undeclared.length ? 1 : 0
  }

  console.error('usage: cli.mjs record [siteDir] [recordFile] | compare <recordFile> [siteDir] [--expect …] [--expect-from-git <range>]')
  return 2
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    process.exit(main(process.argv.slice(2)))
  } catch (error) {
    console.error(`golden: ${error.message}`)
    process.exit(2)
  }
}
