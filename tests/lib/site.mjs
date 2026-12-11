/**
 * The one definition of "the pages of the site" for all checks.
 *
 * Every check works on a directory that holds the site as it is served:
 * today the repository root, later the build output.
 */
import fs from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'

/**
 * Directories that never hold pages of the site: tooling, and build output
 * that may lie inside the repository. Dot entries are skipped as well.
 */
const SKIP_DIRS = new Set(['node_modules', 'scripts', 'docs', 'tests', '_site', 'dist'])
// The source of the content lies at the root. A folder of that name further down is part of the site.
const SKIP_AT_ROOT = new Set(['content'])

/** Site-relative paths of all HTML pages below `root`, sorted. */
export function listPages(root) {
  return listFiles(root).filter((file) => file.endsWith('.html'))
}

/** Site-relative paths of all files below `root`, sorted. */
export function listFiles(root) {
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name) || (dir === root && SKIP_AT_ROOT.has(entry.name))) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) found.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  walk(root)
  return found.sort()
}

/** A page as the checks see it. */
export function parsePage(pagePath, html) {
  const $ = cheerio.load(html)
  return { path: pagePath, html, $, isRedirect: $('meta[http-equiv="refresh" i]').length > 0 }
}

export function readPage(root, pagePath) {
  return parsePage(pagePath, fs.readFileSync(path.join(root, pagePath), 'utf-8'))
}

/**
 * What a check may ask about the site as a whole: which files exist, and
 * which anchors a page offers.
 */
export function siteOf(files, pages) {
  const known = new Set(files)
  const anchors = new Map(pages.map((page) => [page.path, anchorsOf(page)]))
  return {
    has: (file) => known.has(file),
    /** The anchors of a page, or null if the file is no page. */
    anchorsOf: (pagePath) => anchors.get(pagePath) ?? null,
  }
}

const anchorsOf = (page) =>
  new Set(page.$('[id], a[name]').map((_, el) => [page.$(el).attr('id'), page.$(el).attr('name')]).get().filter(Boolean))

/**
 * Resolves a reference found on a page to a site-relative path.
 *
 * Returns null for anything that does not point into the site: other hosts,
 * mailto:, data: and pure fragments.
 */
export function resolveLocal(pagePath, reference) {
  if (!reference || reference.startsWith('#')) return null
  const base = new URL(pagePath, 'http://site.invalid/')
  let url
  try {
    url = new URL(reference, base)
  } catch {
    return null
  }
  if (url.origin !== base.origin) return null
  const resolved = decode(url.pathname).replace(/^\//, '')
  return resolved === '' || resolved.endsWith('/') ? `${resolved}index.html` : resolved
}

/** A malformed escape such as "100%.html" must not stop a whole run. */
function decode(pathname) {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

// A glob as in .gitignore: `*` stays within a directory, `**` crosses them,
// and `**` followed by a slash also matches no directory at all.
//
// Globs can come from commit messages. Runs of `*` are collapsed so that a
// hostile pattern cannot make the match explode.
export function globToRegExp(glob) {
  const source = glob
    .replace(/\*{3,}/g, '**')
    .replace(/[.+^${}()|[\]\\?]/g, '\\$&')
    .replace(/\*\*\//g, '\u0000')
    .replace(/\*\*/g, '\u0001')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '(?:.*/)?')
    .replace(/\u0001/g, '.*')
    .replace(/(\.\*){2,}/g, '.*')
  return new RegExp(`^${source}$`)
}
