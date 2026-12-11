import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as cheerio from 'cheerio'
import check, { divergence } from './inv-10-article-matches-record.mjs'

const RECORD = { slug: 'a', title: 'Long title', description: 'Teaser', date: '2026-01-02', lang: 'en', tags: ['B', 'A'],
  image: 'images/blog/a.png', imageAlt: 'Alt', series: 'ralf' }

const article = ({ title = 'Long title', ogTitle = title, tags = ['A', 'B'], date = 'January 2, 2026' } = {}) => `<html lang="en"><head>
<title>${title} | Ralf D. Müller</title><meta name="description" content="Teaser"><meta property="og:title" content="${ogTitle}">
<meta property="og:image" content="https://rdmueller.github.io/images/blog/a.png">
<script type="application/ld+json">{"headline":"${title}","datePublished":"2026-01-02","inLanguage":"en"}</script></head>
<body><h1>${title}</h1><span class="article-date">${date}</span>
<div class="article-hero"><img src="../../images/blog/a.png" alt="Alt"></div>
<div class="article-tags">${tags.map((tag) => `<span class="blog-tag">${tag}</span>`).join('')}</div></body></html>`

const page = (html, pagePath = 'pages/blog/a.html') => ({ path: pagePath, $: cheerio.load(html), isRedirect: false })

function withRecords(records, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv10-'))
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  for (const record of records) fs.writeFileSync(path.join(dir, 'content/posts', `${record.slug}.json`), JSON.stringify(record))
  const probe = Object.create(check)
  probe.prepare(dir)
  try {
    return run(probe)
  } finally {
    fs.rmSync(dir, { recursive: true })
  }
}

test('INV-10 (#247): an article that says what its record says passes; the order of tags is no difference', () => {
  withRecords([RECORD], (probe) => assert.equal(probe.check(page(article())), null))
})

test('INV-10 (#247): every place that says something else is named', () => {
  withRecords([RECORD], (probe) => {
    const detail = probe.check(page(article({ ogTitle: 'Short', tags: ['A', 'C'], date: 'January 3, 2026' })))
    assert.equal(detail, 'says something else than the record — title: og:title; date: article date; tags: article')
  })
})

test('INV-10 (#247): a post without a record fails', () => {
  withRecords([RECORD], (probe) => assert.equal(probe.check(page(article(), 'pages/blog/b.html')), 'no record content/posts/b.json'))
})

test('INV-10 (#247): only articles are judged', () => {
  assert.equal(check.appliesTo({ path: 'pages/blog/a.html', isRedirect: false }), true)
  assert.equal(check.appliesTo({ path: 'pages/blog/a.html', isRedirect: true }), false)
  assert.equal(check.appliesTo({ path: 'pages/blog.html', isRedirect: false }), false)
  assert.equal(check.appliesTo({ path: 'pages/talks/a.html', isRedirect: false }), false)
})

test('INV-10 (#247): a value the record lacks counts as different', () => {
  assert.deepEqual(divergence({ slug: 'a' }, { title: { h1: 'T', 'og:title': undefined }, tags: { article: ['A'] } }), ['title: h1', 'tags: article'])
})

test('INV-10 (#247): a record that cannot be read fails its page by name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv10-'))
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'content/posts/a.json'), '{"slug": ')
  const probe = Object.create(check)
  probe.prepare(dir)
  assert.match(probe.check(page(article())), /^content\/posts\/a\.json cannot be read: /)
  fs.rmSync(dir, { recursive: true })
})

test('INV-10 (#251): a post with an SVG hero names the raster fallback in its link preview, and only there', () => {
  const svg = { ...RECORD, image: 'images/blog/a.svg' }
  const shared = (preview, hero) => article().replace('https://rdmueller.github.io/images/blog/a.png', preview).replace('../../images/blog/a.png', hero)
  withRecords([svg], (probe) => {
    assert.equal(probe.check(page(shared('https://rdmueller.github.io/images/ralf-mueller.jpg', '../../images/blog/a.svg'))), null)
    assert.match(probe.check(page(shared('https://rdmueller.github.io/images/blog/a.svg', '../../images/blog/a.svg'))), /image: og:image/)
    assert.match(probe.check(page(shared('https://rdmueller.github.io/images/ralf-mueller.jpg', '../../images/ralf-mueller.jpg'))), /image: /)
  })
  withRecords([RECORD], (probe) => assert.match(probe.check(page(article().replace('https://rdmueller.github.io/images/blog/a.png', 'https://rdmueller.github.io/images/ralf-mueller.jpg'))), /image: og:image/))
})
