import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isoDate, sourcesOfPage } from './page-sources.mjs'

test('#247: the date of an article is read in both languages', () => {
  assert.equal(isoDate('11. Dezember 2026'), '2026-12-11')
  assert.equal(isoDate('6 August 2026'), '2026-08-06')
  assert.equal(isoDate('December 11, 2026'), '2026-12-11')
  assert.equal(isoDate('irgendwann'), 'irgendwann')
})

test('#247: a page states its values in many places', () => {
  const page = sourcesOfPage('a', `<html lang="de"><head><title>T | Ralf D. Müller</title><meta name="description" content="D">
    <meta property="og:image" content="https://rdmueller.github.io/images/x.jpg">
    <script type="application/ld+json">{"headline":"T","datePublished":"2026-01-02T08:00:00+01:00"}</script></head>
    <body><h1> T </h1><span class="article-date">2. Januar 2026</span><div class="article-hero"><img src="../../images/blog/a.png" alt="Alt"></div><div class="article-content"><img src="../../images/blog/b.png" alt="B"></div>
    <div class="article-tags"><span class="blog-tag">A</span></div></body></html>`)
  assert.deepEqual(page.title, { h1: 'T', '<title>': 'T', 'og:title': undefined, 'twitter:title': undefined, 'JSON-LD': 'T' })
  assert.deepEqual(page.date, { 'JSON-LD': '2026-01-02', 'article date': '2026-01-02' })
  assert.equal(page.image.hero, 'images/blog/a.png')
  assert.equal(page.image['og:image'], 'images/x.jpg')
  assert.deepEqual(page.tags, { article: ['A'] })
})

test('#247: only the picture at the head of the article is its picture; both title suffixes go', () => {
  const page = sourcesOfPage('elfi-a', `<html><head><title>T | Elfi's Corner</title></head><body>
    <div class="article-content"><div class="video-facade"><img src="../../images/videos/x.jpg" alt="Play video"></div></div></body></html>`)
  assert.equal(page.image.hero, undefined)
  assert.equal(page.imageAlt.hero, undefined)
  assert.equal(page.title['<title>'], 'T')
})
