/**
 * The one definition of "the pages of the site" for all checks.
 *
 * Every check works on a directory that holds the site as it is served:
 * today the repository root, later the build output.
 */
import fs from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'

/** Directories that never hold pages of the site. */
const SKIP_DIRS = new Set(['node_modules', 'scripts', 'docs', 'tests'])

/** Site-relative paths of all HTML pages below `root`, sorted. */
export function listPages(root) {
  return listFiles(root).filter((file) => file.endsWith('.html'))
}

/** Site-relative paths of all files below `root`, sorted. */
export function listFiles(root) {
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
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
  const resolved = decodeURIComponent(url.pathname).replace(/^\//, '')
  return resolved === '' || resolved.endsWith('/') ? `${resolved}index.html` : resolved
}

/** `**` matches across directories, `*` within one. */
export function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*')
  return new RegExp(`^${source}$`)
}
