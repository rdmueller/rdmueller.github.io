import path from 'node:path'
import { serve } from '../../lib/serve.mjs'

/** Without JavaScript a page must show at least this share of its text. */
export const MIN_SHARE = 0.95

/** The text a reader sees in <main>, or in <body> where there is no <main>. */
const visibleText = () => (document.querySelector('main') ?? document.body).innerText.replace(/\s+/g, ' ').trim().length

export function verdict(withJs, withoutJs) {
  if (withJs === 0 || withoutJs >= withJs * MIN_SHARE) return null
  return `${withoutJs} of ${withJs} characters without JavaScript (${Math.round((withoutJs / withJs) * 100)} %)`
}

/**
 * INV-01: the content is in the HTML, not built in the browser.
 *
 * Each page is rendered twice, with and without JavaScript. Requests that
 * leave the site are refused in both runs: the result must not depend on
 * the network, and what another host would add is INV-03's business.
 */
export default {
  id: 'INV-01',
  title: 'content is present without JavaScript',
  hint: 'put the content into the HTML and let the script only enhance it (static-first).',
  appliesTo: (page) => !page.isRedirect,

  async prepare(siteDir, pages) {
    const { chromium } = await import('playwright')
    const server = await serve(path.resolve(siteDir))
    const origin = `http://127.0.0.1:${server.address().port}`
    const browser = await chromium.launch()
    const lengths = new Map()
    const queue = pages.filter((page) => !page.isRedirect).map((page) => page.path)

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
      await Promise.all(Array.from({ length: 4 }, worker))
    } finally {
      await browser.close()
      server.close()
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
