import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
import { builtSite } from '../lib/built.mjs'

// Issue #226: links into a page and the menu button, on the site as it is served.
let server, browser, origin

before(async () => {
  server = await serve(await builtSite())
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
})

async function open(pagePath, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options })
  await context.route((url) => url.origin !== origin, (route) => route.abort())
  const tab = await context.newPage()
  await tab.goto(`${origin}/${pagePath}`, { waitUntil: 'load' })
  return { tab, close: () => context.close() }
}
/** Where the element stands below the top of the window, once scrolling has settled. */
const topOf = (tab, selector) => tab.evaluate(async (sel) => {
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  return document.querySelector(sel).getBoundingClientRect().top
}, selector)

test('#226 AC: a link into the page sets the address, the target stands below the menu bar, Back returns', async () => {
  const { tab, close } = await open('index.html')
  try {
    // #talks stands in the middle of the page: without the rule it would land under the menu bar.
    await tab.locator('a[href="#talks"]').first().click()
    assert.equal(new URL(tab.url()).hash, '#talks')
    const bar = await tab.evaluate(() => document.querySelector('.navbar').getBoundingClientRect().bottom)
    const top = await topOf(tab, '#talks')
    assert.ok(top >= bar && top < 200, `#talks at ${top}px, menu bar ends at ${bar}px`)
    await tab.goBack()
    assert.equal(new URL(tab.url()).hash, '')
    await tab.waitForFunction(() => window.scrollY === 0)
  } finally {
    await close()
  }
})

test('#226 AC: a link to a section of a post works without JavaScript', async () => {
  const { tab, close } = await open('pages/manifesto.html', { javaScriptEnabled: false })
  try {
    const id = await tab.locator('.article-content h2').nth(1).getAttribute('id')
    assert.ok(id)
    await tab.goto(`${origin}/pages/manifesto.html#${id}`)
    // Without JavaScript nothing can be evaluated: the locator tells whether the heading is in the window, below the menu bar.
    const box = await tab.locator(`#${id}`).boundingBox()
    assert.ok(box.y >= 60 && box.y < 200, `heading at ${box.y}px`)
    assert.equal(await tab.locator(`#${id} a.heading-anchor`).getAttribute('href'), `#${id}`)
  } finally {
    await close()
  }
})

test('#226: the menu button says what it does next, in the language of the page', async () => {
  for (const [page, opens, closes] of [['index.html', 'Menü öffnen', 'Menü schließen'], ['pages/manifesto.html', 'Open menu', 'Close menu']]) {
    const { tab, close } = await open(page, { viewport: { width: 390, height: 800 } })
    try {
      const button = tab.locator('.mobile-menu-btn')
      assert.equal(await button.getAttribute('aria-label'), opens)
      await button.click()
      assert.equal(await button.getAttribute('aria-label'), closes)
      assert.equal(await button.getAttribute('aria-expanded'), 'true')
      await tab.keyboard.press('Escape')
      assert.equal(await button.getAttribute('aria-label'), opens)
    } finally {
      await close()
    }
  }
})

test('#226: with reduced motion a link jumps; without, the page may scroll softly', async () => {
  const reduced = await open('index.html')
  const moving = await open('index.html', { reducedMotion: 'no-preference' })
  try {
    const behavior = (tab) => tab.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)
    assert.equal(await behavior(reduced.tab), 'auto')
    assert.equal(await behavior(moving.tab), 'smooth')
  } finally {
    await reduced.close()
    await moving.close()
  }
})
