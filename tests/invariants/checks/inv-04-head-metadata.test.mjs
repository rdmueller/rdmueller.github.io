import { test } from 'node:test'
import assert from 'node:assert/strict'
import check from './inv-04-head-metadata.mjs'
import { parsePage, siteOf } from '../../lib/site.mjs'
import { withPageData } from '../../../scripts/site/frame.mjs'

// Story #243, INV-04: what search engines and link previews read is complete.
const SITE = 'https://rdmueller.github.io/'
const HEAD = {
  canonical: `<link rel="canonical" href="${SITE}pages/x.html">`,
  description: '<meta name="description" content="What the page is about">',
  image: `<meta property="og:image" content="${SITE}images/a.jpg">`,
  data: '<script type="application/ld+json">{"@type":"WebPage"}</script>',
  feed: '<link rel="alternate" type="application/atom+xml" href="feed.xml">',
}
// The canonical address of the fixture is the one of pages/x.html; another page gets its own.
const own = (path, head) => (head.canonical === HEAD.canonical ? { ...head, canonical: `<link rel="canonical" href="${SITE}${path}">` } : head)
const page = (path, given, body = '<h1>Title</h1>', head = own(path, given)) => parsePage(path, `<!DOCTYPE html><html lang="en"><head>\n<title>T</title>\n${Object.values(head).join('\n')}\n</head><body><main>${body}</main></body></html>`)
const without = (name) => Object.fromEntries(Object.entries(HEAD).filter(([key]) => key !== name))
const site = siteOf(['images/a.jpg', 'pages/blog/feed.xml'], [])
const told = (path, head, body) => check.check(page(path, head, body), site)

test('#243 INV-04: a complete page passes', () => {
  assert.equal(told('pages/x.html', without('feed')), null)
  assert.equal(told('pages/blog/a-post.html', HEAD), null)
})

test('#243 AC: a page without canonical address fails and names the missing element', () => {
  assert.equal(told('pages/x.html', without('canonical')), 'no canonical address')
  assert.match(told('pages/x.html', { ...HEAD, canonical: '<link rel="canonical" href="/pages/x.html">' }), /a canonical address that is not its own/)
  // A page copied from another keeps the other's address.
  assert.equal(told('pages/y.html', { ...HEAD, canonical: `<link rel="canonical" href="${SITE}pages/x.html" >` }), `a canonical address that is not its own (${SITE}pages/x.html)`)
  assert.equal(told('pages/x.html', { ...HEAD, second: `<link rel="canonical" href="${SITE}pages/y.html">` }), '2 canonical addresses instead of one')
  for (const home of [SITE, `${SITE}index.html`]) assert.equal(told('index.html', { ...HEAD, canonical: `<link rel="canonical" href="${home}">` }), null)
  assert.equal(told('dark-factory/en/index.html', { ...HEAD, canonical: `<link rel="canonical" href="${SITE}dark-factory/en/">` }), null)
})

test('#243 INV-04: each missing or broken element is named, all of them at once', () => {
  assert.equal(told('pages/x.html', without('description')), 'no description')
  assert.equal(told('pages/x.html', { ...HEAD, description: '<meta name="description" content="  ">' }), 'no description')
  assert.equal(told('pages/x.html', without('image')), 'no og:image')
  assert.match(told('pages/x.html', { ...HEAD, image: `<meta property="og:image" content="${SITE}images/none.jpg">` }), /an og:image that does not exist/)
  assert.match(told('pages/x.html', { ...HEAD, image: '<meta property="og:image" content="../images/a.jpg">' }), /not an absolute address of the site/)
  assert.equal(told('pages/x.html', without('data')), 'no JSON-LD')
  assert.equal(told('pages/x.html', { ...HEAD, data: '<script type="application/ld+json">{"a":</script>' }), 'JSON-LD that does not parse')
  for (const empty of ['{}', '[]', 'null']) assert.equal(told('pages/x.html', { ...HEAD, data: `<script type="application/ld+json">${empty}</script>` }), 'JSON-LD that says nothing')
  // An address with a query names the same file; a malformed one does not stop the run.
  assert.equal(told('pages/x.html', { ...HEAD, image: `<meta property="og:image" content="${SITE}images/a.jpg?v=2">` }), null)
  assert.match(told('pages/x.html', { ...HEAD, image: `<meta property="og:image" content="${SITE}images/a%.jpg">` }), /does not exist/)
  assert.equal(told('pages/x.html', HEAD, '<h1>One</h1><div hidden><h1>Two</h1></div><h1 hidden>Three</h1>'), null)
  assert.equal(told('pages/x.html', HEAD, '<p>no heading</p>'), 'no <h1>')
  assert.equal(told('pages/x.html', HEAD, '<h1>One</h1><h1>Two</h1>'), '2 <h1> instead of one')
  assert.equal(told('pages/x.html', {}, ''), 'no canonical address; no description; no og:image; no JSON-LD; no <h1>')
})

test('#243 INV-04: the index and the posts of Ralf\'s Corner offer the feed; Elfi\'s Corner is not in it', () => {
  assert.match(told('pages/blog/a-post.html', without('feed')), /^no link to the feed/)
  assert.match(told('pages/blog.html', without('feed')), /^no link to the feed/)
  assert.match(told('pages/blog/a-post.html', { ...HEAD, feed: '<link rel="alternate" type="application/atom+xml" href="../feed.xml">' }), /^no link to the feed/)
  assert.equal(told('pages/blog/elfi-nap.html', without('feed')), null)
  assert.equal(told('pages/talks.html', without('feed')), null)
})

test('#243 INV-04: a redirect stub and a page that asks not to be listed are not judged', () => {
  assert.equal(check.appliesTo(parsePage('a.html', '<html><head><meta http-equiv="refresh" content="0; url=b.html"></head></html>')), false)
  assert.equal(check.appliesTo(parsePage('404.html', '<html><head><meta name="robots" content="noindex, follow"></head></html>')), false)
  assert.equal(check.appliesTo(page('pages/x.html', HEAD)), true)
})

test('#243: the build describes a hand-written page from what its head says already', () => {
  const html = `<!DOCTYPE html>\n<html lang="de">\n<head>\n    <title>Impressum | R</title>\n    <meta name="description" content="Wer &quot;hier&quot; schreibt </script>">\n    ${HEAD.canonical}\n</head>\n<body></body></html>`
  const described = withPageData(html)
  const data = JSON.parse(parsePage('pages/x.html', described).$('script[type="application/ld+json"]').text())
  assert.deepEqual(data, { '@context': 'https://schema.org', '@type': 'WebPage', url: `${SITE}pages/x.html`, name: 'Impressum | R',
    description: 'Wer "hier" schreibt </script>', inLanguage: 'de', isPartOf: { '@type': 'WebSite', url: SITE, name: 'Ralf D. Müller' } })
  // The block cannot end early, and everything else stays as it was.
  assert.equal((described.match(/<\/script>/g) ?? []).length, 2)
  assert.equal(described.replace(/    <script type="application\/ld\+json">[\s\S]*?<\/script>\n/, ''), html)
  assert.equal(withPageData(html, 'Blog').includes('"@type": "Blog"'), true)
  // A page that describes itself, names no address or asks not to be listed stays as it is.
  for (const own of [html.replace('</head>', `${HEAD.data}\n</head>`), html.replace(HEAD.canonical, ''), html.replace('</head>', '<meta name="robots" content="noindex">\n</head>')]) {
    assert.equal(withPageData(own), own)
  }
})
