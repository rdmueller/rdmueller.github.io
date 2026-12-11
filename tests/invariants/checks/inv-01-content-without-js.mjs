import path from 'node:path'
import { serve } from '../../lib/serve.mjs'

/** Without JavaScript a page must show at least this share of its text. */
export const MIN_SHARE = 0.95

/**
 * The length of the text a reader sees in <main>, or in <body> where there is
 * no <main>. A <noscript> notice is no content: it must not make up for
 * content that only a script provides.
 */
const visibleText = () => {
  const length = (el) => el.innerText.replace(/\s+/g, ' ').trim().length
  const root = document.querySelector('main') ?? document.body
  // With scripting on, <noscript> is not rendered and adds nothing to subtract.
  const shown = [...root.querySelectorAll('noscript')].filter((el) => el.getClientRects().length > 0)
  return length(root) - shown.reduce((sum, el) => sum + length(el), 0)
}

export function verdict(withJs, withoutJs) {
  if (withJs === 0 || withoutJs >= withJs * MIN_SHARE) return null
  return `${withoutJs} of ${withJs} characters without JavaScript (${Math.round((withoutJs / withJs) * 100)} %)`
}

/**
 * INV-01: the content is in the HTML, not built in the browser.
 *
 * Each page is rendered twice, with and without JavaScript. Requests that
 * leave the site are refused in both runs: the result must not depend on
 * the network.
 *
 * Limit: what a script would fetch from another host is therefore not
 * counted. Today that is the comments from the GitHub API (#256); a post
 * shows up here only if data/comments.json holds comments for it, too.
 */
export default {
  id: 'INV-01',
  title: 'content is present without JavaScript',
  hint: 'put the content into the HTML and let the script only enhance it (static-first).',
  appliesTo: (page) => !page.isRedirect,

  async prepare(siteDir, pages) {
    const { chromium } = await import('playwright')
    const lengths = new Map()
    const queue = pages.filter((page) => !page.isRedirect).map((page) => page.path)
    let server, browser, origin

    const measure = async (pagePath, javaScriptEnabled) => {
      const context = await browser.newContext({ javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block' })
      await context.route((url) => url.origin !== origin, (route) => route.abort())
      const tab = await context.newPage()
      try {
        await tab.goto(`${origin}/${pagePath}`, { waitUntil: 'load', timeout: 30000 })
        await tab.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
        return await tab.evaluate(visibleText)
      } finally {
        await context.close()
      }
    }
    const worker = async () => {
      for (let pagePath = queue.shift(); pagePath; pagePath = queue.shift()) {
        try {
          lengths.set(pagePath, [await measure(pagePath, true), await measure(pagePath, false)])
        } catch (error) {
          lengths.set(pagePath, error)
        }
      }
    }
    try {
      server = await serve(path.resolve(siteDir))
      origin = `http://127.0.0.1:${server.address().port}`
      browser = await chromium.launch()
      await Promise.all(Array.from({ length: 4 }, worker))
    } finally {
      // A browser that did not start must not leave the server listening.
      await browser?.close()
      server?.close()
    }
    this.lengths = lengths
  },

  check(page) {
    const measured = this.lengths?.get(page.path)
    if (!measured) throw new Error('the page was not measured')
    if (measured instanceof Error) throw measured
    return verdict(...measured)
  },
}
