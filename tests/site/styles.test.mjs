import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
import { builtSite } from '../lib/built.mjs'

// Issue #232: focus, links in text and print, on the site as it is served.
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

async function open(pagePath, media) {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  await context.route((url) => url.origin !== origin, (route) => route.abort())
  const tab = await context.newPage()
  if (media) await tab.emulateMedia({ media })
  await tab.goto(`${origin}/${pagePath}`, { waitUntil: 'load' })
  return { tab, close: () => context.close() }
}

test('#232 AC: printing an article yields text and images without navigation, comments or footer', async () => {
  const { tab, close } = await open('pages/blog/yegge-heresy.html', 'print')
  try {
    for (const chrome of ['.skip-link', '.navbar', '.footer', '.comments-section', '.article-footer', '.heading-anchor']) {
      assert.equal(await tab.locator(`${chrome}:visible`).count(), 0, `${chrome} is printed`)
    }
    assert.ok(await tab.locator('.comments-section').count() > 0, 'the post has comments to hide')
    assert.ok(await tab.locator('h1').isVisible())
    assert.ok(await tab.locator('.article-content p').first().isVisible())
    assert.ok(await tab.locator('.article-hero img').isVisible())
  } finally {
    await close()
  }
})

test('#232: every year of the talks is printed, not only the open tab', async () => {
  const screen = await open('pages/talks.html')
  const print = await open('pages/talks.html', 'print')
  try {
    const all = await print.tab.locator('.talk-item').count()
    assert.ok(await screen.tab.locator('.talk-item:visible').count() < all)
    assert.equal(await print.tab.locator('.talk-item:visible').count(), all)
  } finally {
    await screen.close()
    await print.close()
  }
})

test('#232: a link in running text is underlined; a button and a menu entry are not', async () => {
  const { tab, close } = await open('pages/datenschutz.html')
  try {
    const line = (selector) => tab.locator(selector).first().evaluate((el) => getComputedStyle(el).textDecorationLine)
    assert.equal(await line('main p a:not([class])'), 'underline')
    assert.equal(await line('.nav-links a'), 'none')
  } finally {
    await close()
  }
  const home = await open('index.html')
  try {
    assert.equal(await home.tab.locator('main a.btn').first().evaluate((el) => getComputedStyle(el).textDecorationLine), 'none')
  } finally {
    await home.close()
  }
})

test('#232 AC: keyboard focus is visible on links, buttons, tabs and cards', async () => {
  const { tab, close } = await open('index.html')
  try {
    const seen = new Map()
    for (let i = 0; i < 60; i += 1) {
      await tab.keyboard.press('Tab')
      const focus = await tab.evaluate(() => {
        // The focus may sit inside a component: follow it into its shadow tree.
        let el = document.activeElement
        while (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
        const style = getComputedStyle(el)
        return { kind: el.className || el.tagName, outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2, shadow: style.boxShadow !== 'none' }
      })
      seen.set(focus.kind, focus.outline || focus.shadow)
    }
    assert.ok(seen.size > 5, `only ${seen.size} kinds of element took the focus`)
    assert.deepEqual([...seen].filter(([, visible]) => !visible).map(([kind]) => kind), [])
  } finally {
    await close()
  }
})
