import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recordOf } from './extract.mjs'
import { losses, parseDeclaration, declarationsIn, judge, report } from './diff.mjs'

// Story #238 — golden master.

const PAGE = `<!DOCTYPE html><html lang="en"><head>
  <title>A Post | Ralf</title>
  <meta name="viewport" content="width=device-width">
  <meta name="description" content="What it is about">
  <link rel="canonical" href="https://example.org/pages/blog/a.html">
  <meta property="og:image" content="https://example.org/images/a.jpg">
  <script type="application/ld+json">{"@type":"BlogPosting","datePublished":"2026-12-11","author":{"name":"Ralf"}}</script>
  <style>.x{color:red}</style>
</head><body>
  <nav><ul><li><a href="../../index.html#about">Über mich</a></li></ul></nav>
  <main><article>
    <h1>A Post</h1>
    <p>First   paragraph
       with a <a href="other.html#part">link</a>.</p>
    <p>Second paragraph.</p>
    <img src="../../images/a.jpg" alt="A picture">
    <script>console.log('not content')</script>
  </article></main>
  <footer><p>Ralf D. Müller</p><a href="../impressum.html">Impressum</a></footer>
</body></html>`

test('#238: the record separates content from frame and ignores markup', () => {
  const record = recordOf('pages/blog/a.html', PAGE)
  assert.deepEqual(record.mainText, ['A Post', 'First paragraph with a link.', 'Second paragraph.'])
  assert.deepEqual(record.frameText, ['Über mich', 'Ralf D. Müller', 'Impressum'])
})

test('#238: links and images are recorded as a reader would reach them', () => {
  const record = recordOf('pages/blog/a.html', PAGE)
  assert.deepEqual(record.links, ['index.html#about', 'pages/blog/other.html#part', 'pages/impressum.html'])
  assert.deepEqual(record.images, ['images/a.jpg | alt=A picture'])
})

test('#238: metadata includes head tags and flattened JSON-LD, but not the viewport', () => {
  const { meta } = recordOf('pages/blog/a.html', PAGE)
  assert.ok(meta.includes('lang=en'))
  assert.ok(meta.includes('title=A Post | Ralf'))
  assert.ok(meta.includes('description=What it is about'))
  assert.ok(meta.includes('canonical=https://example.org/pages/blog/a.html'))
  assert.ok(meta.includes('jsonld.datePublished=2026-12-11'))
  assert.ok(meta.includes('jsonld.author.name=Ralf'))
  assert.ok(!meta.some((line) => line.startsWith('viewport')))
})

test('#238: a page without <main> is recorded as content only', () => {
  const record = recordOf('a.html', '<body><p>Moved.</p></body>')
  assert.deepEqual(record.mainText, ['Moved.'])
  assert.deepEqual(record.frameText, [])
})

const site = (html, files = []) => ({ pages: { 'pages/blog/a.html': recordOf('pages/blog/a.html', html) }, files })

test('#238 AC1: comparing a site against its own record reports nothing', () => {
  assert.deepEqual(losses(site(PAGE), site(PAGE)), [])
})

test('#238 AC2: a missing paragraph is reported with page and text', () => {
  const found = losses(site(PAGE), site(PAGE.replace('<p>Second paragraph.</p>', '')))
  assert.deepEqual(found, [{ page: 'pages/blog/a.html', category: 'mainText', lost: ['Second paragraph.'] }])
})

test('#238: added content, markup changes and reordering are not losses', () => {
  const changed = PAGE.replace('<p>Second paragraph.</p>', '<div class="new"><p>Second paragraph.</p></div><p>Third.</p>')
  assert.deepEqual(losses(site(PAGE), site(changed)), [])
})

test('#238: a changed meta value, a lost link, a lost image and a lost alt text are losses', () => {
  const changed = PAGE.replace('What it is about', 'Something else')
    .replace('<a href="../impressum.html">Impressum</a>', 'Impressum')
    .replace('alt="A picture"', 'alt=""')
  const categories = losses(site(PAGE), site(changed)).map((l) => l.category)
  assert.deepEqual(categories, ['links', 'images', 'meta'])
})

test('#238: a missing page and a missing non-HTML file are losses; new ones are not', () => {
  const base = { pages: { 'a.html': recordOf('a.html', '<p>x</p>') }, files: ['a.html', 'text/a.txt', 'feed.xml'] }
  const next = { pages: { 'b.html': recordOf('b.html', '<p>y</p>') }, files: ['b.html', 'feed.xml', 'new.txt'] }
  assert.deepEqual(losses(base, next), [
    { page: 'a.html', category: 'page', lost: ['the page is gone'] },
    { page: 'text/a.txt', category: 'file', lost: ['the file is gone'] },
  ])
})

test('#238: a declaration needs a glob and a reason; the category is optional', () => {
  assert.deepEqual(
    (({ glob, category, reason }) => ({ glob, category, reason }))(parseDeclaration('pages/** frameText footer unified (#227)')),
    { glob: 'pages/**', category: 'frameText', reason: 'footer unified (#227)' }
  )
  assert.equal(parseDeclaration('pages/blog/a.html typo fixed').category, null)
  assert.throws(() => parseDeclaration('pages/**'), /gives no reason/)
  assert.throws(() => parseDeclaration('pages/** meta'), /gives no reason/)
})

test('#238: declarations are read from commit messages', () => {
  const messages = 'fix: unify footer\n\nGolden-Expect: pages/** frameText footer unified\n\nfeat: other\ngolden-expect: index.html meta new title\n'
  assert.deepEqual(declarationsIn(messages).map((d) => d.glob), ['pages/**', 'index.html'])
})

test('#238 AC3: a declared loss does not fail; an undeclared one still does', () => {
  const found = [
    { page: 'pages/blog/a.html', category: 'frameText', lost: ['Ralf D. Müller | Software Architect'] },
    { page: 'pages/blog/a.html', category: 'mainText', lost: ['Second paragraph.'] },
  ]
  const verdict = judge(found, [parseDeclaration('pages/** frameText footer unified')])
  assert.deepEqual(verdict.undeclared.map((l) => l.category), ['mainText'])
  assert.deepEqual(verdict.declared.map((l) => l.reason), ['footer unified'])
  assert.deepEqual(verdict.unused, [])
})

test('#238: a declaration that matches nothing is reported, not failed', () => {
  const verdict = judge([], [parseDeclaration('pages/nope.html typo')])
  assert.equal(verdict.undeclared.length, 0)
  assert.equal(verdict.unused.length, 1)
  assert.match(report(verdict), /matched nothing/)
})

test('#238: the report names page, category and lost text, and shows how to declare', () => {
  const text = report(judge([{ page: 'pages/blog/a.html', category: 'mainText', lost: ['Second paragraph.'] }], []))
  assert.match(text, /FAILED/)
  assert.match(text, /pages\/blog\/a\.html \[mainText\]/)
  assert.match(text, /Second paragraph\./)
  assert.match(text, /Golden-Expect: pages\/blog\/a\.html mainText/)
})

test('#238: pages and files that are gone are listed by name', () => {
  const text = report(judge([{ page: 'text/a.txt', category: 'file', lost: ['the file is gone'] }], []))
  assert.match(text, /1 page\(s\) or file\(s\) are gone:\n    - text\/a\.txt/)
})
