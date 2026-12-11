import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
import { builtSite } from '../lib/built.mjs'

// Story #223: the talks page and the conference cards, in a browser, with and without JavaScript.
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
  const asked = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    asked.push(url.pathname)
    return url.origin === origin ? route.continue() : route.abort()
  })
  const tab = await context.newPage()
  await tab.goto(`${origin}/${pagePath}`, { waitUntil: 'load' })
  await tab.waitForLoadState('networkidle')
  return { tab, asked, close: () => context.close() }
}
const shown = (tab, selector) => tab.locator(selector).evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().height > 0).length)

test('#223 AC: without JavaScript the talks page shows every talk under the heading of its year', async () => {
  const { tab, asked, close } = await open('pages/talks.html', { javaScriptEnabled: false })
  const all = await tab.locator('.talk-item').count()
  assert.ok(all > 100)
  assert.equal(await shown(tab, '.talk-item'), all)
  const years = await tab.locator('.tab-content').count()
  assert.equal(await shown(tab, 'h2.tab-year'), years)
  // The links of the years lead to the sections.
  const first = await tab.locator('.tab-btn').first().getAttribute('href')
  assert.equal(await tab.locator(first).count(), 1)
  assert.ok(!asked.some((file) => file.endsWith('.json')), 'the page loads no data')
  await close()
})

test('#223 AC: with JavaScript the years are tabs: one year shown, roles set, arrow keys move', async () => {
  const { tab, close } = await open('pages/talks.html')
  assert.equal(await tab.locator('#tabs-nav').getAttribute('role'), 'tablist')
  const tabs = tab.locator('#tabs-nav [role="tab"]')
  const count = await tabs.count()
  assert.equal(await tab.locator('[role="tabpanel"]').count(), count)
  assert.equal(await shown(tab, '[role="tabpanel"]'), 1)
  assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
  assert.deepEqual(await tabs.evaluateAll((all) => all.map((t) => t.tabIndex)), [0, ...Array(count - 1).fill(-1)])
  // Each tab names its panel, each panel its tab.
  for (const pair of await tabs.evaluateAll((all) => all.map((t) => [t.id, t.getAttribute('aria-controls'), document.getElementById(t.getAttribute('aria-controls'))?.getAttribute('aria-labelledby')]))) {
    assert.equal(pair[0], pair[2])
  }
  await tabs.first().focus()
  await tab.keyboard.press('ArrowRight')
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
  assert.equal(await tab.evaluate(() => document.activeElement.id), await tabs.nth(1).getAttribute('id'))
  assert.equal(await tab.locator('[role="tabpanel"]:not([hidden])').getAttribute('id'), await tabs.nth(1).getAttribute('aria-controls'))
  await tab.keyboard.press('ArrowLeft')
  await tab.keyboard.press('ArrowLeft')
  assert.equal(await tabs.last().getAttribute('aria-selected'), 'true')
  await tab.keyboard.press('Home')
  assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
  await tabs.nth(3).focus()
  await tab.keyboard.press(' ')
  assert.equal(await tabs.nth(3).getAttribute('aria-selected'), 'true')
  await tabs.nth(2).click()
  assert.equal(await tabs.nth(2).getAttribute('aria-selected'), 'true')
  assert.equal(new URL(tab.url()).hash, '') // a click switches the tab, it does not jump
  await close()
})

test('#223: a link to a year opens that year', async () => {
  const { tab, close } = await open('pages/talks.html#talks-2019')
  assert.equal(await tab.locator('[role="tabpanel"]:not([hidden])').getAttribute('id'), 'talks-2019')
  assert.equal(await tab.locator('[role="tab"][aria-selected="true"]').textContent(), '2019')
  // The tabs are in view, below the fixed menu bar.
  const top = await tab.locator('#tabs-nav').evaluate((nav) => nav.getBoundingClientRect().top)
  assert.ok(top > 50 && top < 300, `tabs at ${top}px`)
  await close()
})

test('#223 AC: the talks show the same dates west of UTC', async () => {
  const dates = async (timezoneId) => {
    const { tab, close } = await open('pages/talks.html', { timezoneId })
    const found = await tab.locator('.talk-item').evaluateAll((all) => all.map((item) => item.querySelector('.day').textContent + item.querySelector('.month').textContent + item.closest('.tab-content').id))
    await close()
    return found
  }
  assert.deepEqual(await dates('America/Los_Angeles'), await dates('Europe/Berlin'))
})

test('#223 AC: without JavaScript the home page shows the conference logos', async () => {
  const { tab, asked, close } = await open('index.html', { javaScriptEnabled: false })
  const cards = tab.locator('#conference-logos .conference-card')
  assert.ok(await cards.count() >= 20)
  assert.equal(await shown(tab, '#conference-logos .conference-card'), await cards.count())
  await cards.first().scrollIntoViewIfNeeded()
  assert.ok(await cards.first().locator('img').evaluate((img) => img.complete && img.naturalWidth > 0))
  assert.ok(!asked.some((file) => file.endsWith('.json')))
  await close()
})

test('#223: a card opens the talks of its conference; the details are loaded with the first click only', async () => {
  const { tab, asked, close } = await open('index.html')
  assert.ok(!asked.some((file) => file.endsWith('.json')))
  const card = tab.locator('.conference-card[data-conference="javaland"]')
  await card.scrollIntoViewIfNeeded()
  await card.click()
  await tab.locator('.conf-lightbox.visible').waitFor()
  assert.equal(await tab.locator('#conf-lightbox-title').textContent(), 'JavaLand')
  assert.ok(await tab.locator('.conf-talks-list li').count() >= 8)
  assert.match(await tab.locator('.conf-talks-list .talk-date').first().textContent(), /^\d{2}\.\d{2}\.\d{4}$/)
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'conf-lightbox-close')
  await tab.keyboard.press('Escape')
  await tab.locator('.conf-lightbox:not(.visible)').waitFor({ state: 'attached' })
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('data-conference')), 'javaland')
  await tab.locator('.conference-card[data-conference="it-tage"]').click()
  await tab.locator('.conf-lightbox.visible').waitFor()
  assert.equal(await tab.locator('#conf-lightbox-title').textContent(), 'IT-Tage')
  assert.deepEqual(asked.filter((file) => file.endsWith('.json')), ['/data/conference-details.json'])
  await close()
})
