import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
import { builtSite } from '../lib/built.mjs'
import { listPages } from '../lib/site.mjs'

// Story #222: what a browser really loads. A lazy image near the window is loaded at once,
// so only a browser can tell what a first visit costs.
const BUDGET = 500 * 1024
let server, browser, origin, site

before(async () => {
  site = await builtSite()
  server = await serve(site)
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
})

const TABS = 6
/** How long a page may take to fetch its images, in ms. */
const PATIENCE = 20_000

/** One page on a first visit: the bytes of images it loads, the images that failed, the images it does not show. */
async function firstVisit(tab, page) {
  let bytes = 0
  const pending = new Set()
  const failed = []
  const started = (request) => { if (request.resourceType() === 'image') pending.add(request) }
  const ended = async (request) => {
    // Only what this visit asked for counts: a late image of the page before belongs to that page.
    if (!pending.has(request)) return
    try {
      const response = await request.response()
      if (!response || response.status() >= 400) failed.push(request.url())
      else bytes += (await request.sizes()).responseBodySize
    } finally {
      // Whatever the browser says about the request: it is over, and the page must not wait for it.
      pending.delete(request)
    }
  }
  tab.on('request', started)
  tab.on('requestfinished', ended)
  tab.on('requestfailed', ended)
  await tab.goto(`${origin}/${page}`, { waitUntil: 'load' })
  // After the page has loaded, a browser still asks for the lazy images near the window: wait until it asks for nothing more.
  const deadline = Date.now() + PATIENCE
  for (let quiet = 0; quiet < 3;) {
    await tab.waitForTimeout(60)
    quiet = pending.size === 0 ? quiet + 1 : 0
    // A request that never ends must fail the test, not hang it.
    if (quiet < 3 && Date.now() > deadline) throw new Error(`${page}: after ${PATIENCE / 1000} s still waiting for ${[...pending].map((request) => request.url()).join(', ')}`)
  }
  tab.off('request', started)
  tab.off('requestfinished', ended)
  tab.off('requestfailed', ended)
  const unshown = await tab.evaluate(() => [...document.images].filter((img) => img.complete && img.naturalWidth === 0 && img.getAttribute('src')).map((img) => img.getAttribute('src')))
  return { page, bytes, failed, unshown }
}

/** Every page of the site on a first visit, several tabs at a time. */
async function firstVisits(viewport) {
  const context = await browser.newContext({ viewport })
  await context.route((url) => url.origin !== origin, (route) => route.abort())
  const pages = listPages(site)
  const visits = []
  try {
    await Promise.all(Array.from({ length: TABS }, async () => {
      const tab = await context.newPage()
      // A first visit: nothing comes from the cache of an earlier page.
      await (await context.newCDPSession(tab)).send('Network.setCacheDisabled', { cacheDisabled: true })
      while (pages.length) visits.push(await firstVisit(tab, pages.pop()))
    }))
  } finally {
    // Also when one tab gave up: the others must not go on beside the next test.
    await context.close()
  }
  return { visits, failed: visits.flatMap((visit) => visit.failed) }
}

for (const [name, viewport] of [['a desktop, 1200 px wide', { width: 1200, height: 900 }], ['a phone, 390 px wide', { width: 390, height: 800 }]]) {
  test(`#222 AC: on ${name} no page loads more than 500 kB of images on a first visit, and every image it asks for arrives`, async () => {
    const { visits, failed } = await firstVisits(viewport)
    assert.ok(visits.length > 100)
    assert.deepEqual(visits.filter((visit) => visit.bytes > BUDGET).map((visit) => `${visit.page}: ${Math.round(visit.bytes / 1024)} kB`), [])
    assert.deepEqual(failed, [])
    assert.deepEqual(visits.filter((visit) => visit.unshown.length).map((visit) => `${visit.page}: ${visit.unshown.join(', ')}`), [])
    // The budget is not met by loading nothing: a post still shows its hero.
    const post = visits.find((visit) => visit.page === 'pages/blog/yegge-heresy.html')
    assert.ok(post.bytes > 20 * 1024, `the post loaded ${post.bytes} bytes of images`)
  })
}
