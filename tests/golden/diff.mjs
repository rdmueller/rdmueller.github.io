/**
 * Compares a site against a recorded one. The rule: nothing disappears
 * undeclared. (Story #238)
 *
 * Added pages, lines, links and images never fail — a new post adds them.
 * Whatever the recorded site had and the new one lacks is a loss, unless a
 * declaration covers it.
 */
import { CATEGORIES, VERBATIM } from './extract.mjs'
import { globToRegExp } from '../lib/site.mjs'

/** Categories a declaration may name; the last three are losses of whole items. */
export const DECLARABLE = [...CATEGORIES, 'entries', 'page', 'file']

/**
 * Two lines are the same if they differ only in whitespace: a template or a
 * minifier may move the spaces between tags. In a code block they count.
 */
const keyOf = (line) => (line.startsWith(VERBATIM) ? line : line.replace(/\s+/g, ''))

/** Lines of `before` that `after` has fewer of. A line used twice counts twice. */
export function lostLines(before, after) {
  const left = new Map()
  for (const line of after) left.set(keyOf(line), (left.get(keyOf(line)) || 0) + 1)
  const lost = []
  for (const line of before) {
    const key = keyOf(line)
    if (left.get(key) > 0) left.set(key, left.get(key) - 1)
    else lost.push(line)
  }
  return lost
}

/**
 * @typedef {{pages: Record<string, Record<string, string[]>>, files: Record<string, number>, entries: Record<string, string[]>}} SiteRecord
 * @param {SiteRecord} base
 * @param {SiteRecord} next
 * @returns {{page: string, category: string, lost: string[]}[]}
 */
export function losses(base, next) {
  const found = []
  for (const [page, record] of Object.entries(base.pages)) {
    const other = next.pages[page]
    if (!other) {
      found.push({ page, category: 'page', lost: ['the page is gone'] })
      continue
    }
    for (const category of CATEGORIES) {
      const lost = lostLines(record[category] || [], other[category] || [])
      if (lost.length) found.push({ page, category, lost })
    }
  }
  for (const [file, size] of Object.entries(base.files)) {
    if (file.endsWith('.html')) continue
    if (!(file in next.files)) found.push({ page: file, category: 'file', lost: ['the file is gone'] })
    else if (size > 0 && next.files[file] === 0) found.push({ page: file, category: 'file', lost: ['the file is empty now'] })
  }
  for (const [file, entries] of Object.entries(base.entries || {})) {
    if (!(file in next.files)) continue
    const lost = lostLines(entries, (next.entries || {})[file] || [])
    if (lost.length) found.push({ page: file, category: 'entries', lost })
  }
  return found
}

/**
 * Parses one declaration: `<glob> [<category>] <reason>`.
 *
 * The reason is required: a declaration without one says nothing a reviewer
 * could check.
 */
export function parseDeclaration(text) {
  const [glob, ...rest] = text.trim().split(/\s+/)
  if (!glob) throw new Error('declaration is empty')
  const named = DECLARABLE.find((category) => category.toLowerCase() === (rest[0] || '').toLowerCase())
  if (named) rest.shift()
  const reason = rest.join(' ')
  if (!reason) throw new Error(`declaration "${text.trim()}" gives no reason`)
  return { glob, category: named || null, reason, matches: globToRegExp(glob) }
}

/**
 * Declarations in a commit message or a pull request description: lines
 * `Golden-Expect: <glob> [<category>] <reason>`.
 *
 * A malformed line is returned as a problem, not thrown: history cannot be
 * rewritten just to fix a typo in a trailer.
 */
export function declarationsIn(text) {
  const declarations = []
  const problems = []
  for (const found of text.matchAll(/^Golden-Expect:[ \t]*(.*)$/gim)) {
    try {
      declarations.push(parseDeclaration(found[1]))
    } catch (error) {
      problems.push(error.message)
    }
  }
  return { declarations, problems }
}

/** Splits losses into declared and undeclared ones, and finds unused declarations. */
export function judge(found, declarations) {
  const used = new Set()
  const undeclared = []
  const declared = []
  for (const loss of found) {
    const covers = declarations.filter((d) => d.matches.test(loss.page) && (!d.category || d.category === loss.category))
    covers.forEach((d) => used.add(d))
    if (covers.length) declared.push({ ...loss, reason: covers[0].reason })
    else undeclared.push(loss)
  }
  return { undeclared, declared, unused: declarations.filter((d) => !used.has(d)) }
}

/**
 * The report a person reads. Long lists are cut; the counts stay exact.
 *
 * @param {boolean} options.gated  false: losses are shown, but do not fail
 */
export function report({ undeclared, declared, unused }, { limit = 5, gated = true, problems = [] } = {}) {
  const lines = []
  if (undeclared.length) {
    lines.push(
      gated
        ? `Golden master FAILED — ${undeclared.length} undeclared loss(es):`
        : `Golden master: ${undeclared.length} loss(es), not gated — this change only edits content:`,
      ''
    )
    const whole = undeclared.filter((loss) => loss.category === 'page' || loss.category === 'file')
    if (whole.length) {
      lines.push(`${whole.length} page(s) or file(s):`)
      for (const loss of whole.slice(0, limit * 4)) lines.push(`    - ${loss.page}: ${loss.lost[0]}`)
      if (whole.length > limit * 4) lines.push(`    … and ${whole.length - limit * 4} more`)
    }
    for (const loss of undeclared.filter((l) => !whole.includes(l))) {
      lines.push(`${loss.page} [${loss.category}] lost ${loss.lost.length}:`)
      for (const line of loss.lost.slice(0, limit)) lines.push(`    - ${cut(line)}`)
      if (loss.lost.length > limit) lines.push(`    … and ${loss.lost.length - limit} more`)
    }
    if (gated) {
      lines.push(
        '',
        'If a loss is intended, declare it in the description of the pull request',
        'or in a commit message:',
        '    Golden-Expect: <page glob> [<category>] <reason>',
        'for example:',
        `    Golden-Expect: ${undeclared[0].page} ${undeclared[0].category} <why this is intended>`
      )
    }
  } else {
    lines.push('Golden master ok — nothing disappeared undeclared.')
  }
  if (declared.length) {
    lines.push('', `Declared losses (${declared.length}):`)
    for (const [reason, group] of Map.groupBy(declared, (loss) => loss.reason)) {
      lines.push(`    ${reason}:`)
      for (const loss of group.slice(0, limit * 2)) lines.push(`        ${loss.page} [${loss.category}] ${loss.lost.length}`)
      if (group.length > limit * 2) lines.push(`        … and ${group.length - limit * 2} more`)
    }
  }
  if (unused.length) {
    lines.push('', 'Declarations that matched nothing (check for typos):')
    for (const d of unused) lines.push(`    ${d.glob} ${d.category || ''} ${d.reason}`.replace(/\s+/g, ' '))
  }
  if (problems.length) {
    lines.push('', 'Declarations that could not be read and were ignored:')
    for (const problem of problems) lines.push(`    ${problem}`)
  }
  return lines.join('\n')
}

const cut = (line) => (line.length > 160 ? `${line.slice(0, 157)}…` : line)
