import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePage, siteOf } from '../../lib/site.mjs'
import inv07 from './inv-07-links-and-html.mjs'

// Story #241.
const doc = (body, head = '') => `<!DOCTYPE html><html lang="de"><head><title>t</title>${head}</head><body>${body}</body></html>`

function siteWith(pages, files = []) {
  const parsed = Object.entries(pages).map(([path, html]) => parsePage(path, html))
  const site = siteOf([...Object.keys(pages), ...files], parsed)
  return { check: (path) => inv07.check(parsed.find((page) => page.path === path), site) }
}

test('#241 AC: a link to a page that does not exist names the target', () => {
  const { check } = siteWith({ 'pages/blog.html': doc('<a href="blog/does-not-exist.html">x</a>') })
  assert.match(check('pages/blog.html'), /blog\/does-not-exist\.html \(no such file\)/)
})

test('INV-07: links, images, scripts and stylesheets that exist pass', () => {
  const { check } = siteWith(
    { 'pages/a.html': doc('<a href="b.html">b</a><a href="../index.html#about">home</a><img src="../images/x.png" alt=""><script src="/js/main.js"></script>',
        '<link rel="stylesheet" href="../css/style.min.css">'),
      'pages/b.html': doc('<p>b</p>'), 'index.html': doc('<section id="about">x</section>') },
    ['images/x.png', 'js/main.js', 'css/style.min.css'])
  assert.equal(check('pages/a.html'), null)
})

test('INV-07: a missing image, also in srcset, is found', () => {
  const { check } = siteWith({ 'a.html': doc('<img src="x.png" srcset="x.png 1x, y.png 2x" alt="">') }, ['x.png'])
  assert.match(check('a.html'), /y\.png \(no such file\)/)
})

test('INV-07: an anchor that does not exist is found, on the page and on another', () => {
  const { check } = siteWith({ 'a.html': doc('<a href="#nope">x</a><a href="b.html#gone">y</a><a href="#here">z</a><p id="here">.</p>'),
    'b.html': doc('<p id="there">.</p>') })
  const detail = check('a.html')
  assert.match(detail, /#nope \(no such anchor\)/)
  assert.match(detail, /b\.html#gone \(no such anchor\)/)
  assert.doesNotMatch(detail, /#here/)
})

test('INV-07: "#", "#top" and encoded anchors are fine', () => {
  const { check } = siteWith({ 'a.html': doc('<a href="#">x</a><a href="#top">y</a><a href="#%C3%BCber">z</a><p id="über">.</p>') })
  assert.equal(check('a.html'), null)
})

test('INV-07: an element with id and name offers both anchors', () => {
  const { check } = siteWith({ 'a.html': doc('<a href="#x">x</a><a href="#y">y</a><a id="x" name="y">.</a>') })
  assert.equal(check('a.html'), null)
})

test('INV-07: links that leave the site are not followed', () => {
  const { check } = siteWith({ 'a.html': doc('<a href="https://example.org/x">x</a><a href="mailto:a@example.org">m</a>') })
  assert.equal(check('a.html'), null)
})

test('INV-07: canonical and og:image must exist on the site', () => {
  const head = '<link rel="canonical" href="https://rdmueller.github.io/pages/a.html"><meta property="og:image" content="https://rdmueller.github.io/images/gone.jpg">'
  const { check } = siteWith({ 'pages/a.html': doc('<p>x</p>', head) })
  assert.match(check('pages/a.html'), /\/images\/gone\.jpg \(no such file\)/)
  assert.doesNotMatch(check('pages/a.html'), /pages\/a\.html \(/)
})

test('INV-07: a directory address means its index.html', () => {
  const { check } = siteWith({ 'a.html': doc('<a href="/dark-factory/">x</a><a href="/missing/">y</a>'), 'dark-factory/index.html': doc('<p>x</p>') })
  assert.match(check('a.html'), /\/missing\/ \(no such file\)/)
  assert.doesNotMatch(check('a.html'), /dark-factory/)
})

test('INV-07: duplicate ids, unclosed elements, missing alt and wrong nesting are found', () => {
  const { check } = siteWith({ 'a.html': doc('<p id="a">x</p><p id="a">y</p>'), 'b.html': doc('<div><span></div>'),
    'c.html': doc('<img src="c.html">'), 'd.html': doc('<ul><div>x</div></ul>') })
  assert.match(check('a.html'), /Duplicate ID "a" \[no-dup-id\]/)
  assert.match(check('b.html'), /\[close-order\]/)
  assert.match(check('c.html'), /\[wcag\/h37\]/)
  assert.match(check('d.html'), /\[element-permitted-content\]/)
})

test('INV-07: a long list of problems is cut short', () => {
  const links = Array.from({ length: 9 }, (_, i) => `<a href="gone-${i}.html">x</a>`).join('')
  const { check } = siteWith({ 'a.html': doc(links) })
  assert.match(check('a.html'), /… and 4 more/)
})
