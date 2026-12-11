import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'

// Story #257: the video lightbox, on the site as it is served.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
let server, browser, origin

before(async () => {
  server = await serve(REPO)
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
})

/** Opens a page; every request that leaves the site is refused and noted. */
async function open(pagePath, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options })
  const asked = []
  await context.route((url) => url.origin !== origin, (route) => {
    asked.push(new URL(route.request().url()).hostname)
    return route.abort()
  })
  const tab = await context.newPage()
  await tab.goto(`${origin}/${pagePath}`, { waitUntil: 'load' })
  await tab.waitForLoadState('networkidle')
  return { tab, asked, close: () => context.close() }
}
const youtube = (hosts) => hosts.filter((host) => /youtube|ytimg|google/.test(host))

test('#257 AC1: a click opens the video in the lightbox, Escape closes it, focus returns', async () => {
  const { tab, close } = await open('index.html')
  const button = tab.locator('#talks a[data-youtube]').first()
  await button.click()
  const lightbox = tab.locator('#video-lightbox')
  await assert.doesNotReject(lightbox.waitFor({ state: 'visible' }))
  assert.equal(await lightbox.getAttribute('aria-hidden'), 'false')
  assert.match(await lightbox.locator('iframe').getAttribute('src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?autoplay=1$/)
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'video-lightbox-close')

  await tab.keyboard.press('Escape')
  assert.equal(await lightbox.getAttribute('aria-hidden'), 'true')
  assert.equal(await lightbox.locator('iframe').count(), 0)
  assert.equal(await button.evaluate((el) => el === document.activeElement), true)
  await close()
})

test('#257 AC2: without JavaScript the button is a normal link to YouTube', async () => {
  const { tab, close } = await open('index.html', { javaScriptEnabled: false })
  const hrefs = await tab.locator('a[data-youtube]').evaluateAll((links) => links.map((a) => a.href))
  assert.ok(hrefs.length > 0)
  for (const href of hrefs) assert.match(href, /^https:\/\/(youtu\.be\/|www\.youtube\.com\/watch\?v=)[\w-]{11}$/)
  await close()
})

test('#257 AC3: nothing is asked of YouTube before the click, the player only after it', async () => {
  for (const pagePath of ['index.html', 'pages/blog/solid-semantic-anchor.html', 'pages/blog/semantic-anchors-video.html',
    'pages/talks/dark-factory-risikoklasse.html', 'dark-factory/index.html']) {
    const { tab, asked, close } = await open(pagePath)
    assert.deepEqual(youtube(asked), [], `${pagePath} asked before the click`)
    await tab.locator('a[data-youtube]').first().click()
    await tab.locator('#video-lightbox.active').waitFor()
    await tab.waitForLoadState('networkidle')
    assert.deepEqual([...new Set(youtube(asked))], ['www.youtube-nocookie.com'], pagePath)
    await close()
  }
})

test('#257: a recording in the talks list opens in the lightbox, too', async () => {
  const { tab, close } = await open('pages/talks.html')
  // The newest year need not hold a recording: take the first one that is shown, or open its year.
  const year = await tab.locator('.tab-content:has(.talk-links a[data-youtube])').first().getAttribute('data-year')
  await tab.locator(`.tab-btn[data-year="${year}"], [data-year="${year}"]:not(.tab-content)`).first().click()
  const link = tab.locator(`.tab-content[data-year="${year}"] .talk-links a[data-youtube]`).first()
  await link.scrollIntoViewIfNeeded()
  await link.click()
  await tab.locator('#video-lightbox.active').waitFor()
  await tab.locator('.video-lightbox-close').click()
  assert.equal(await tab.locator('#video-lightbox').getAttribute('aria-hidden'), 'true')
  await close()
})

test('#257: a click with a modifier key is left to the browser', async () => {
  const { tab, close } = await open('index.html')
  await tab.locator('#talks a[data-youtube]').first().click({ modifiers: ['Control'] })
  assert.equal(await tab.locator('#video-lightbox.active').count(), 0)
  await close()
})

test('#257: the three recordings that lost their link are in the talks list', async () => {
  const { tab, close } = await open('pages/talks.html')
  const hrefs = await tab.locator('.talk-links a[data-youtube]').evaluateAll((links) => links.map((a) => a.href))
  for (const id of ['zeKc7FFSSv0', 'U5e7F3LnHvY', 'Gagw6qa8sek']) assert.ok(hrefs.some((href) => href.includes(id)), id)
  await close()
})

test('#257: after closing, "Back" does not load the player again', async () => {
  const { tab, asked, close } = await open('pages/blog.html')
  await tab.goto(`${origin}/index.html`, { waitUntil: 'load' })
  await tab.locator('#talks a[data-youtube]').first().click()
  await tab.locator('#video-lightbox.active').waitFor()
  await tab.keyboard.press('Escape')
  const before = asked.length
  await tab.goBack({ waitUntil: 'load' })
  assert.match(tab.url(), /pages\/blog\.html$/)
  assert.equal(youtube(asked.slice(before)).length, 0)
  await close()
})

test('#257: Escape after a closed conference card leaves the focus on the video button', async () => {
  const { tab, close } = await open('index.html')
  const card = tab.locator('.conference-card').first()
  await card.scrollIntoViewIfNeeded()
  await card.click()
  await tab.locator('.conf-lightbox.visible').waitFor()
  await tab.keyboard.press('Escape')
  await tab.locator('.conf-lightbox.visible').waitFor({ state: 'detached' }).catch(() => {})
  const button = tab.locator('#talks a[data-youtube]').first()
  await button.click()
  await tab.locator('#video-lightbox.active').waitFor()
  await tab.keyboard.press('Escape')
  assert.equal(await button.evaluate((el) => el === document.activeElement), true)
  await close()
})

test('#257: a Short opens in a portrait player', async () => {
  const { tab, close } = await open('pages/blog/solid-semantic-anchor.html')
  await tab.locator('.video-facade a').click()
  const frame = tab.locator('#video-lightbox.active iframe')
  await frame.waitFor()
  const box = await frame.boundingBox()
  assert.ok(box.height > box.width * 1.6, `player is ${Math.round(box.width)}×${Math.round(box.height)}`)
  assert.ok(box.height <= 720, 'player fits the window')
  await close()
})
