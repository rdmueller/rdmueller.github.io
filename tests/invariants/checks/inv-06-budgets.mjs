import fs from 'node:fs'
import path from 'node:path'
import { resolveLocal } from '../../lib/site.mjs'

const SITE_URL = 'https://rdmueller.github.io/'
const KB = 1024
/** What a page may weigh (decision of the owner, issue #244). */
export const BUDGETS = { images: 500 * KB, preview: 300 * KB, scripts: 30 * KB }

const kb = (bytes) => `${Math.round(bytes / KB)} kB`
const over = (what, bytes, budget) => (bytes > budget ? `${what}: ${kb(bytes)}, budget ${kb(budget)}` : null)

let siteDir
const bytesOf = (file) => {
  const full = path.join(siteDir, file)
  return fs.existsSync(full) && fs.statSync(full).isFile() ? fs.statSync(full).size : 0
}
const sum = (files) => [...new Set(files.filter(Boolean))].reduce((total, file) => total + bytesOf(file), 0)

/** The heaviest file an image may load: its src, or the largest candidate of its srcset (a dense screen picks that one). */
const heaviest = (pagePath, $img) => {
  const candidates = [$img.attr('src'), ...($img.attr('srcset') ?? '').split(',').map((candidate) => candidate.trim().split(/\s+/)[0])]
  const files = candidates.filter(Boolean).map((address) => resolveLocal(pagePath, address)).filter(Boolean)
  return files.sort((a, b) => bytesOf(b) - bytesOf(a))[0]
}

/**
 * INV-06: a page stays light. Counted from the files of the built site:
 * the images a page loads at once (every <img> that is not lazy, at its
 * heaviest candidate), its link
 * preview, and its scripts. What a browser really loads on a first visit —
 * lazy images near the window included — measures tests/site/images.test.mjs.
 */
export default {
  id: 'INV-06',
  title: 'a page stays within its budgets: images, link preview, scripts',
  hint: 'an image: name the original, the build serves a lighter variant (ADR-004); state width or sizes for images shown small, and loading="lazy" below the first screen. A link preview: name an image the build can shrink to 1200 px. A script: remove what the page does not need.',
  prepare(dir) {
    siteDir = dir
  },
  check(page) {
    const { $ } = page
    const local = (selector, attribute) => $(selector).map((_, el) => resolveLocal(page.path, $(el).attr(attribute))).get()
    const previews = $('meta[property="og:image"], meta[name="twitter:image"]').map((_, el) => $(el).attr('content')).get()
      .filter((address) => address?.startsWith(SITE_URL)).map((address) => resolveLocal('index.html', address.slice(SITE_URL.length)))
    const eager = $('img[src]').get().filter((el) => ($(el).attr('loading') ?? '').toLowerCase() !== 'lazy')
    const problems = [
      over('images loaded at once', sum(eager.map((el) => heaviest(page.path, $(el)))), BUDGETS.images),
      over('link preview', Math.max(0, ...previews.filter(Boolean).map(bytesOf)), BUDGETS.preview),
      over('scripts', sum(local('script[src]', 'src')), BUDGETS.scripts),
    ].filter(Boolean)
    return problems.length ? problems.join('; ') : null
  },
}
