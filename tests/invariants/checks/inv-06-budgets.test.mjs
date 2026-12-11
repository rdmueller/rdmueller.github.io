import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import check, { BUDGETS } from './inv-06-budgets.mjs'
import { parsePage } from '../../lib/site.mjs'

// Story #244, INV-06: a page stays light.
const SITE = 'https://rdmueller.github.io/'
const KB = 1024

/** A small site of files with the given sizes; `told` judges a page of it. */
function siteWith(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'budgets-'))
  for (const [file, bytes] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), Buffer.alloc(bytes))
  }
  check.prepare(dir)
  return { told: (html, file = 'pages/blog/a.html') => check.check(parsePage(file, `<html><head>${html}</head></html>`)), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }
}

test('#244 AC: a page with a 3 MB hero image fails and shows weight and budget', () => {
  const { told, remove } = siteWith({ 'images/hero.webp': 3000 * KB, 'images/light.webp': 100 * KB })
  try {
    assert.equal(told('<img src="../../images/hero.webp" alt="">'), 'images loaded at once: 3000 kB, budget 500 kB')
    assert.equal(told('<img src="../../images/light.webp" alt="">'), null)
    // What waits for the reader does not count; the same image twice counts once.
    assert.equal(told('<img src="../../images/light.webp" alt=""><img src="../../images/light.webp" alt=""><img src="../../images/hero.webp" alt="" loading="lazy">'), null)
    assert.equal(told('<img src="https://example.org/a.png" alt=""><img src="../../images/none.png" alt="">'), null)
  } finally {
    remove()
  }
})

test('#244 INV-06: a heavy link preview and heavy scripts are named, all at once', () => {
  const { told, remove } = siteWith({ 'images/og.jpg': 301 * KB, 'images/ok.jpg': 300 * KB, 'js/main.js': 16 * KB, 'js/more.js': 15 * KB, 'images/hero.webp': 501 * KB })
  try {
    assert.equal(told(`<meta property="og:image" content="${SITE}images/og.jpg">`), 'link preview: 301 kB, budget 300 kB')
    assert.equal(told(`<meta name="twitter:image" content="${SITE}images/og.jpg">`), 'link preview: 301 kB, budget 300 kB')
    assert.equal(told(`<meta property="og:image" content="${SITE}images/ok.jpg"><meta property="og:image" content="https://example.org/big.jpg">`), null)
    assert.equal(told('<script src="../../js/main.js"></script>'), null)
    assert.equal(told('<script src="../../js/main.js"></script><script src="../../js/more.js"></script><script src="https://gc.zgo.at/count.js"></script>'), 'scripts: 31 kB, budget 30 kB')
    assert.equal(told(`<img src="../../images/hero.webp" alt=""><meta property="og:image" content="${SITE}images/og.jpg"><script src="../../js/main.js"></script><script src="../../js/more.js"></script>`),
      'images loaded at once: 501 kB, budget 500 kB; link preview: 301 kB, budget 300 kB; scripts: 31 kB, budget 30 kB')
    assert.deepEqual(BUDGETS, { images: 500 * KB, preview: 300 * KB, scripts: 30 * KB })
  } finally {
    remove()
  }
})

test('#244 INV-06: an image counts with the heaviest file of its srcset, and LAZY is lazy', () => {
  const { told, remove } = siteWith({ 'v/a.480.webp': 100 * KB, 'v/a.960.webp': 300 * KB, 'v/a.1600.webp': 600 * KB })
  try {
    assert.equal(told('<img src="../../v/a.960.webp" srcset="../../v/a.480.webp 480w, ../../v/a.960.webp 960w" alt="">'), null)
    assert.equal(told('<img src="../../v/a.960.webp" srcset="../../v/a.480.webp 480w, ../../v/a.960.webp 960w, ../../v/a.1600.webp 1600w" alt="">'), 'images loaded at once: 600 kB, budget 500 kB')
    assert.equal(told('<img src="../../v/a.1600.webp" alt="" loading="LAZY">'), null)
  } finally {
    remove()
  }
})
