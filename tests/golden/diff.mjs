/**
 * Compares a site against a recorded one. The rule: nothing disappears
 * undeclared. (Story #238)
 *
 * Added pages, lines, links and images never fail — a new post adds them.
 * Whatever the recorded site had and the new one lacks is a loss, unless a
 * declaration covers it.
 */
import { CATEGORIES } from './extract.mjs'
import { globToRegExp } from '../lib/site.mjs'

/** Categories a declaration may name. `page` and `file` are whole-item losses. */
export const DECLARABLE = [...CATEGORIES, 'page', 'file']

/**
 * @param {{pages: Record<string, object>, files: string[]}} base
 * @param {{pages: Record<string, object>, files: string[]}} next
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
      const present = new Set(other[category])
      const lost = [...new Set(record[category])].filter((line) => !present.has(line))
      if (lost.length) found.push({ page, category, lost })
    }
  }
  const files = new Set(next.files)
  for (const file of base.files) {
    if (!file.endsWith('.html') && !files.has(file)) found.push({ page: file, category: 'file', lost: ['the file is gone'] })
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
  const category = DECLARABLE.includes(rest[0]) ? rest.shift() : null
  const reason = rest.join(' ')
  if (!reason) throw new Error(`declaration "${text.trim()}" gives no reason`)
  return { glob, category, reason, matches: globToRegExp(glob) }
}

/** Declarations from commit messages: lines `Golden-Expect: <glob> [<category>] <reason>`. */
export function declarationsIn(messages) {
  return [...messages.matchAll(/^Golden-Expect:\s*(.+)$/gim)].map((found) => parseDeclaration(found[1]))
}

/** Splits losses into declared and undeclared ones, and finds unused declarations. */
export function judge(found, declarations) {
  const used = new Set()
  const undeclared = []
  const declared = []
  for (const loss of found) {
    const cover = declarations.find((d) => d.matches.test(loss.page) && (!d.category || d.category === loss.category))
    if (cover) {
      used.add(cover)
      declared.push({ ...loss, reason: cover.reason })
    } else {
      undeclared.push(loss)
    }
  }
  return { undeclared, declared, unused: declarations.filter((d) => !used.has(d)) }
}

/** The report a person reads. Long lists are cut; the count stays exact. */
export function report({ undeclared, declared, unused }, { limit = 5 } = {}) {
  const lines = []
  if (undeclared.length) {
    lines.push(`Golden master FAILED — ${undeclared.length} undeclared loss(es):`, '')
    const whole = undeclared.filter((loss) => loss.category === 'page' || loss.category === 'file')
    if (whole.length) {
      lines.push(`${whole.length} page(s) or file(s) are gone:`)
      for (const loss of whole.slice(0, limit * 4)) lines.push(`    - ${loss.page}`)
      if (whole.length > limit * 4) lines.push(`    … and ${whole.length - limit * 4} more`)
    }
    for (const loss of undeclared.filter((l) => !whole.includes(l))) {
      lines.push(`${loss.page} [${loss.category}] lost ${loss.lost.length}:`)
      for (const line of loss.lost.slice(0, limit)) lines.push(`    - ${cut(line)}`)
      if (loss.lost.length > limit) lines.push(`    … and ${loss.lost.length - limit} more`)
    }
    lines.push(
      '',
      'If a loss is intended, declare it in a commit message of this pull request:',
      '    Golden-Expect: <page glob> [<category>] <reason>',
      'for example:',
      `    Golden-Expect: ${undeclared[0].page} ${undeclared[0].category} <why this is intended>`
    )
  } else {
    lines.push('Golden master ok — nothing disappeared undeclared.')
  }
  if (declared.length) {
    const byReason = Map.groupBy(declared, (loss) => loss.reason)
    lines.push('', 'Declared losses:')
    for (const [reason, group] of byReason) lines.push(`    ${group.length} × ${reason}`)
  }
  if (unused.length) {
    lines.push('', 'Declarations that matched nothing (check for typos):')
    for (const d of unused) lines.push(`    ${d.glob} ${d.category || ''} ${d.reason}`.replace(/\s+/g, ' '))
  }
  return lines.join('\n')
}

const cut = (line) => (line.length > 160 ? `${line.slice(0, 157)}…` : line)
