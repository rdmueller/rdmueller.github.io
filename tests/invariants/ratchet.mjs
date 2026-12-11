/**
 * The ratchet: known violations are tolerated, new ones are not, and a
 * violation that has been fixed must leave the baseline.
 *
 * So a baseline can only shrink. (Story #239)
 */

/**
 * @param {string[]} violating  pages that violate the invariant now
 * @param {string[]} baseline   pages that are known to violate it
 * @returns {{added: string[], fixed: string[], ok: boolean}}
 */
export function ratchet(violating, baseline) {
  const now = new Set(violating)
  const known = new Set(baseline)
  const added = [...now].filter((page) => !known.has(page)).sort()
  const fixed = [...known].filter((page) => !now.has(page)).sort()
  return { added, fixed, ok: added.length === 0 && fixed.length === 0 }
}

/** Runs one check over the pages it applies to. */
export function violationsOf(check, pages) {
  const found = []
  for (const page of pages) {
    if (check.appliesTo && !check.appliesTo(page)) continue
    const detail = check.check(page)
    if (detail) found.push({ page: page.path, detail })
  }
  return found
}

/** What a person has to read when the ratchet fails. */
export function report(check, violations, { added, fixed }) {
  const detailOf = Object.fromEntries(violations.map((v) => [v.page, v.detail]))
  const lines = []
  if (added.length) {
    lines.push(`${check.id} FAILED — ${check.title}`)
    lines.push(`  ${added.length} new violation(s):`)
    for (const page of added) lines.push(`    ${page}: ${detailOf[page]}`)
  }
  if (fixed.length) {
    lines.push(`${check.id} FAILED — baseline is out of date`)
    lines.push(`  ${fixed.length} page(s) no longer violate ${check.id}. Remove them from the baseline`)
    lines.push('  (npm run check -- --prune):')
    for (const page of fixed) lines.push(`    ${page}`)
  }
  return lines.join('\n')
}
