#!/usr/bin/env node
/**
 * Golden master: record a site, compare another one against the record.
 *
 *   node tests/golden/cli.mjs record  [siteDir] [recordFile]
 *   node tests/golden/cli.mjs compare <recordFile> [siteDir]
 *        [--expect "<glob> [<category>] <reason>"]...
 *        [--expect-from-git <range>]     declarations in commit messages
 *        [--expect-from-env <NAME>]      declarations in an environment variable
 *        [--gate-on-structural <range>]  fail only if the range changes tooling
 *                                        or many pages; otherwise report only
 *
 * The record is not committed. The reference is always a git revision:
 * check it out, record it, compare the new state against it. CI does this
 * with the base of the pull request.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { listFiles } from '../lib/site.mjs'
import { recordOf, entriesOf } from './extract.mjs'
import { losses, parseDeclaration, declarationsIn, judge, report } from './diff.mjs'
import { structuralReason, parseNameStatus } from './scope.mjs'

const DEFAULT_RECORD = '.tmp/golden/base.json'
const OPTIONS = ['--expect', '--expect-from-git', '--expect-from-env', '--gate-on-structural']

export function recordSite(siteDir) {
  const pages = {}
  const files = {}
  const entries = {}
  for (const file of listFiles(siteDir)) {
    const full = path.join(siteDir, file)
    files[file] = fs.statSync(full).size
    if (file.endsWith('.html')) pages[file] = recordOf(file, fs.readFileSync(full, 'utf-8'))
    if (file.endsWith('.xml')) entries[file] = entriesOf(fs.readFileSync(full, 'utf-8'))
  }
  return { pages, files, entries }
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf-8' })

/** Splits the arguments into positional ones and option values. */
export function parseArgs(args) {
  const positional = []
  const options = Object.fromEntries(OPTIONS.map((name) => [name, []]))
  for (let i = 0; i < args.length; i++) {
    if (OPTIONS.includes(args[i])) {
      if (args[i + 1] === undefined) throw new Error(`${args[i]} needs a value`)
      options[args[i]].push(args[++i])
    } else if (args[i].startsWith('--')) {
      throw new Error(`unknown option ${args[i]}`)
    } else {
      positional.push(args[i])
    }
  }
  return { positional, options }
}

function collectDeclarations(options) {
  const declarations = options['--expect'].map(parseDeclaration)
  const problems = []
  const texts = [
    ...options['--expect-from-git'].map((range) => git('log', '--format=%B', range)),
    ...options['--expect-from-env'].map((name) => process.env[name] || ''),
  ]
  for (const text of texts) {
    const read = declarationsIn(text)
    declarations.push(...read.declarations)
    problems.push(...read.problems)
  }
  return { declarations, problems }
}

export function main(argv) {
  const [command, ...args] = argv
  const { positional, options } = parseArgs(args)

  if (command === 'record') {
    const siteDir = path.resolve(positional[0] || '_site')
    const file = path.resolve(positional[1] || DEFAULT_RECORD)
    const record = recordSite(siteDir)
    if (!Object.keys(record.pages).length) throw new Error(`no pages found in ${siteDir}`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(record), 'utf-8')
    console.log(`golden: recorded ${Object.keys(record.pages).length} pages and ${Object.keys(record.files).length} files to ${file}`)
    return 0
  }

  if (command === 'compare') {
    if (!positional[0]) throw new Error('compare needs a record file')
    const base = JSON.parse(fs.readFileSync(path.resolve(positional[0]), 'utf-8'))
    const next = recordSite(path.resolve(positional[1] || '_site'))
    const { declarations, problems } = collectDeclarations(options)
    const verdict = judge(losses(base, next), declarations)

    const range = options['--gate-on-structural'].at(-1)
    const reason = range ? structuralReason(parseNameStatus(git('diff', '--name-status', range))) : 'no range given'
    const gated = reason !== null

    const text = report(verdict, { gated, problems })
    console.log(text)
    if (range && gated) console.log(`\nGated because ${reason}.`)
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Golden master\n\n\`\`\`\n${report(verdict, { limit: 3, gated, problems })}\n\`\`\`\n`)
    }
    return gated && verdict.undeclared.length ? 1 : 0
  }

  console.error('usage: cli.mjs record [siteDir] [recordFile] | compare <recordFile> [siteDir] [options]')
  return 2
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(main(process.argv.slice(2)))
  } catch (error) {
    console.error(`golden: ${error.message}`)
    process.exit(2)
  }
}
