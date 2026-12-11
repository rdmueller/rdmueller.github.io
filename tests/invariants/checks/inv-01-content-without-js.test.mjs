import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parsePage } from '../../lib/site.mjs'
import inv01, { verdict } from './inv-01-content-without-js.mjs'

// Story #242. Guards #223, #224, #226.

test('INV-01: 95 % of the text without JavaScript is enough, less is not', () => {
  assert.equal(verdict(1000, 1000), null)
  assert.equal(verdict(1000, 950), null)
  assert.equal(verdict(1000, 949), '949 of 1000 characters without JavaScript (95 %)')
  assert.equal(verdict(2177, 292), '292 of 2177 characters without JavaScript (13 %)')
})

test('INV-01: an empty page and a page that shows more without JavaScript pass', () => {
  assert.equal(verdict(0, 0), null)
  assert.equal(verdict(100, 180), null)
})

test('#242 AC: a page whose content is built in the browser fails with both text lengths', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv01-'))
  const text = 'Static-first means the content is in the HTML. '.repeat(10)
  const pages = {
    'static.html': `<main><p>${text}</p></main><script>document.title = 'enhanced'</script>`,
    'built.html': `<main><p>Intro.</p><div id="list"></div></main><script>document.getElementById('list').textContent = ${JSON.stringify(text)}</script>`,
    'notice.html': `<main><div id="list"></div><noscript><p>${text}</p></noscript></main><script>document.getElementById('list').textContent = ${JSON.stringify(text)}</script>`,
  }
  for (const [name, html] of Object.entries(pages)) fs.writeFileSync(path.join(dir, name), `<!DOCTYPE html><html lang="en"><head><title>t</title></head><body>${html}</body></html>`)
  const parsed = Object.keys(pages).map((name) => parsePage(name, fs.readFileSync(path.join(dir, name), 'utf-8')))
  const check = Object.create(inv01)
  await check.prepare(dir, parsed)
  const of = (name) => check.check(parsed.find((page) => page.path === name))
  assert.equal(of('static.html'), null)
  assert.match(of('built.html'), /^6 of \d+ characters without JavaScript \(1 %\)$/)
  // A <noscript> notice does not make up for content that only a script provides.
  assert.match(of('notice.html'), /^0 of \d+ characters/)
})

test('INV-01: a page that was not measured does not pass', () => {
  const check = Object.create(inv01)
  check.lengths = new Map()
  assert.throws(() => check.check(parsePage('a.html', '<main>x</main>')), /not measured/)
})
