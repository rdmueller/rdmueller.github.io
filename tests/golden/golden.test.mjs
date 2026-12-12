import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { recordOf, entriesOf } from './extract.mjs'
import { losses, lostLines, parseDeclaration, declarationsIn, judge, report } from './diff.mjs'
import { structuralReason, parseNameStatus } from './scope.mjs'
import { parseArgs } from './cli.mjs'

// Story #238 — golden master.

const PAGE = `<!DOCTYPE html><html lang="en"><head>
  <meta charset="UTF-8">
  <title>A Post | Ralf</title>
  <meta name="viewport" content="width=device-width">
  <meta name="description" content="What it is about">
  <link rel="canonical" href="https://example.org/pages/blog/a.html">
  <link rel="stylesheet" href="../../css/style.min.css">
  <meta property="og:image" content="https://example.org/images/a.jpg">
  <script type="application/ld+json">{"@type":"BlogPosting","datePublished":"2026-12-11","author":{"name":"Ralf"},"keywords":["a","b"]}</script>
  <style>.x{color:red}</style>
</head><body>
  <nav><button aria-label="Menü öffnen"></button><ul><li><a href="../../index.html#about">Über mich</a></li></ul></nav>
  <main><article>
    <div><span class="badge">EN</span><span class="tag">GenAI</span></div>
    <h1>A Post</h1>
    <p>First   paragraph
       with a <a href="other.html#part">link</a>.</p>
    <p>Second paragraph.</p>
    <img src="../../images/a.jpg" alt="A picture">
    <pre><code>if (x) {
    return 1
}</code></pre>
    <iframe src="https://www.youtube.com/embed/abc"></iframe>
    <script>console.log('not content')</script>
  </article></main>
  <footer><p>Ralf D. Müller</p><a href="../impressum.html">Impressum</a></footer>
  <script src="../../js/main.js"></script>
</body></html>`

const siteOf = (pages, files = {}, entries = {}) => ({
  pages: Object.fromEntries(Object.entries(pages).map(([p, html]) => [p, recordOf(p, html)])),
  files,
  entries,
})
const site = (html) => siteOf({ 'pages/blog/a.html': html })
const categories = (found) => found.map((l) => l.category)

test('#238: the record separates content from frame and ignores markup', () => {
  const record = recordOf('pages/blog/a.html', PAGE)
  assert.deepEqual(record.mainText, [
    'ENGenAI', 'A Post', 'First paragraph with a link.', 'Second paragraph.',
    'pre| if (x) {', 'pre|     return 1', 'pre| }',
  ])
  assert.deepEqual(record.frameText, ['Über mich', 'Ralf D. Müller', 'Impressum'])
})

test('#238: links and images are recorded as a reader would reach them', () => {
  const record = recordOf('pages/blog/a.html', PAGE)
  assert.deepEqual(record.links, ['index.html#about', 'pages/blog/other.html#part', 'pages/impressum.html'])
  assert.deepEqual(record.images, ['images/a.jpg | alt=A picture'])
  assert.deepEqual(recordOf('index.html', '<a href="pages/talks.html?year=2026#top">x</a>').links, ['pages/talks.html?year=2026#top'])
})

test('#238: scripts, stylesheets, embeds and custom elements are recorded as assets', () => {
  const record = recordOf('pages/blog/a.html', PAGE)
  assert.deepEqual(record.assets, ['script=js/main.js', 'stylesheet=css/style.min.css', 'iframe=https://www.youtube.com/embed/abc'])
  const button = recordOf('index.html', '<body><talk-it-over url="https://example.org/text/index.txt" prompt="x"></talk-it-over></body>')
  assert.deepEqual(button.assets, ['element=talk-it-over url=https://example.org/text/index.txt'])
})

test('#238: text that lives in attributes only is recorded as labels', () => {
  assert.deepEqual(recordOf('pages/blog/a.html', PAGE).labels, ['aria-label=Menü öffnen'])
})

test('#238: metadata includes head tags and flattened JSON-LD, but not the viewport', () => {
  const { meta } = recordOf('pages/blog/a.html', PAGE)
  for (const line of ['lang=en', 'charset=UTF-8', 'title=A Post | Ralf', 'description=What it is about',
    'canonical=https://example.org/pages/blog/a.html', 'jsonld.datePublished=2026-12-11', 'jsonld.author.name=Ralf',
    'jsonld.keywords[]=a', 'jsonld.keywords[]=b']) {
    assert.ok(meta.includes(line), line)
  }
  assert.ok(!meta.some((line) => line.startsWith('viewport')))
})

test('#238: a page without <main> is recorded as content only', () => {
  const record = recordOf('a.html', '<body><p>Moved.</p></body>')
  assert.deepEqual(record.mainText, ['Moved.'])
  assert.deepEqual(record.frameText, [])
})

test('#238: a row of buttons is one line per button, so a new button loses nothing', () => {
  const bar = (tags) => `<main><div>${tags.map((t) => `<button>${t}</button>`).join('\n')}</div></main>`
  assert.deepEqual(losses(site(bar(['Alle', 'GenAI'])), site(bar(['Alle', '3D Printing', 'GenAI']))), [])
})

test('#238 AC1: comparing a site against its own record reports nothing', () => {
  assert.deepEqual(losses(site(PAGE), site(PAGE)), [])
})

test('#238 AC2: a missing paragraph is reported with page and text', () => {
  const found = losses(site(PAGE), site(PAGE.replace('<p>Second paragraph.</p>', '')))
  assert.deepEqual(found, [{ page: 'pages/blog/a.html', category: 'mainText', lost: ['Second paragraph.'] }])
})

test('#238: added content, new wrappers and a new order are not losses', () => {
  const changed = PAGE.replace('<p>Second paragraph.</p>', '')
    .replace('<h1>A Post</h1>', '<div class="new"><p>Second paragraph.</p></div><h1>A Post</h1><p>Third.</p>')
  assert.deepEqual(losses(site(PAGE), site(changed)), [])
})

test('#238: whitespace between tags may change; reordered JSON-LD lists too', () => {
  const changed = PAGE.replace('<span class="badge">EN</span><span class="tag">GenAI</span>', '<span>EN</span>\n  <span>GenAI</span>')
    .replace('"keywords":["a","b"]', '"keywords":["b","a"]')
  assert.deepEqual(losses(site(PAGE), site(changed)), [])
})

test('#238: a code block flattened to one line is a loss', () => {
  const changed = PAGE.replace('if (x) {\n    return 1\n}', 'if (x) { return 1 }')
  assert.deepEqual(categories(losses(site(PAGE), site(changed))), ['mainText'])
})

test('#238: a line used twice counts twice', () => {
  assert.deepEqual(lostLines(['a', 'a', 'b'], ['a', 'b']), ['a'])
  assert.deepEqual(lostLines(['a', 'b'], ['b', 'a', 'a']), [])
  const twice = '<main><a href="x.html">x</a></main><footer><a href="x.html">x</a></footer>'
  const once = '<main>x</main><footer><a href="x.html">x</a></footer>'
  assert.deepEqual(categories(losses(siteOf({ 'a.html': twice }), siteOf({ 'a.html': once }))), ['links'])
})

test('#238: text moved from content to frame is a loss of content', () => {
  const moved = PAGE.replace('<p>Second paragraph.</p>', '').replace('<footer>', '<footer><p>Second paragraph.</p>')
  assert.deepEqual(categories(losses(site(PAGE), site(moved))), ['mainText'])
})

test('#238: each category reports its own loss', () => {
  const cases = {
    links: PAGE.replace('<a href="../impressum.html">Impressum</a>', 'Impressum'),
    images: PAGE.replace('<img src="../../images/a.jpg" alt="A picture">', ''),
    labels: PAGE.replace(' aria-label="Menü öffnen"', ''),
    assets: PAGE.replace('<script src="../../js/main.js"></script>', ''),
    meta: PAGE.replace('What it is about', 'Something else'),
  }
  for (const [category, changed] of Object.entries(cases)) {
    assert.deepEqual(categories(losses(site(PAGE), site(changed))), [category], category)
  }
  assert.deepEqual(categories(losses(site(PAGE), site(PAGE.replace('alt="A picture"', 'alt=""')))), ['images'])
  assert.deepEqual(categories(losses(site(PAGE), site(PAGE.replace(/<iframe.*<\/iframe>/, '')))), ['assets'])
})

test('#238: a missing page, a missing file and an emptied file are losses; new ones are not', () => {
  const base = siteOf({ 'a.html': '<p>x</p>' }, { 'a.html': 9, 'text/a.txt': 20, 'feed.xml': 300, 'js/main.js': 50 })
  const next = siteOf({ 'b.html': '<p>y</p>' }, { 'b.html': 9, 'feed.xml': 310, 'js/main.js': 0, 'new.txt': 5 })
  assert.deepEqual(losses(base, next), [
    { page: 'a.html', category: 'page', lost: ['the page is gone'] },
    { page: 'text/a.txt', category: 'file', lost: ['the file is gone'] },
    { page: 'js/main.js', category: 'file', lost: ['the file is empty now'] },
  ])
})

test('#238: an address dropped from feed or sitemap is a loss', () => {
  const sitemap = (urls) => `<urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join('')}</urlset>`
  assert.deepEqual(entriesOf(sitemap(['https://x/a', 'https://x/b'])), ['https://x/a', 'https://x/b'])
  assert.deepEqual(entriesOf('<feed><id>https://x/feed</id><entry><id>https://x/a</id></entry></feed>'), ['https://x/feed', 'https://x/a'])
  const base = siteOf({}, { 'sitemap.xml': 100 }, { 'sitemap.xml': ['https://x/a', 'https://x/b'] })
  const next = siteOf({}, { 'sitemap.xml': 60 }, { 'sitemap.xml': ['https://x/b', 'https://x/c'] })
  assert.deepEqual(losses(base, next), [{ page: 'sitemap.xml', category: 'entries', lost: ['https://x/a'] }])
})

test('#238: a declaration needs a glob and a reason; the category is optional', () => {
  const plain = ({ glob, category, reason }) => ({ glob, category, reason })
  assert.deepEqual(plain(parseDeclaration('pages/** frameText footer unified (#227)')),
    { glob: 'pages/**', category: 'frameText', reason: 'footer unified (#227)' })
  assert.equal(parseDeclaration('pages/blog/a.html typo fixed').category, null)
  assert.equal(parseDeclaration('pages/** MainText reworded').category, 'mainText')
  assert.throws(() => parseDeclaration('pages/**'), /gives no reason/)
  assert.throws(() => parseDeclaration('pages/** meta'), /gives no reason/)
})

test('#238: declarations are read from commit messages and descriptions', () => {
  const text = 'fix: unify footer\n\nGolden-Expect: pages/** frameText footer unified\n\nfeat: other\ngolden-expect: index.html meta new title\n'
  const read = declarationsIn(text)
  assert.deepEqual(read.declarations.map((d) => d.glob), ['pages/**', 'index.html'])
  assert.deepEqual(read.problems, [])
})

test('#238: a malformed declaration is a problem, not a crash, and does not swallow the next line', () => {
  const read = declarationsIn('Golden-Expect:\nsecond line of the message\nGolden-Expect: pages/**\nGolden-Expect: a.html typo')
  assert.deepEqual(read.declarations.map((d) => d.glob), ['a.html'])
  assert.equal(read.problems.length, 2)
  assert.match(report(judge([], read.declarations), { problems: read.problems }), /could not be read and were ignored/)
})

test('#238 AC3: a declared loss does not fail; an undeclared one still does', () => {
  const found = [
    { page: 'pages/blog/a.html', category: 'frameText', lost: ['Ralf D. Müller | Software Architect'] },
    { page: 'pages/blog/a.html', category: 'mainText', lost: ['Second paragraph.'] },
  ]
  const verdict = judge(found, [parseDeclaration('pages/** frameText footer unified')])
  assert.deepEqual(categories(verdict.undeclared), ['mainText'])
  assert.deepEqual(verdict.declared.map((l) => l.reason), ['footer unified'])
  assert.deepEqual(verdict.unused, [])
})

test('#238: declared losses are listed by page, so a wide declaration hides nothing', () => {
  const found = [{ page: 'pages/old.html', category: 'page', lost: ['the page is gone'] }]
  const text = report(judge(found, [parseDeclaration('** cleanup')]))
  assert.match(text, /Golden master ok/)
  assert.match(text, /cleanup:\n\s+pages\/old\.html \[page\]/)
})

test('#238: overlapping declarations all count as used; one that matches nothing is reported', () => {
  const found = [{ page: 'a.html', category: 'meta', lost: ['x'] }]
  const verdict = judge(found, [parseDeclaration('a.html one'), parseDeclaration('** meta two'), parseDeclaration('nope.html three')])
  assert.deepEqual(verdict.unused.map((d) => d.reason), ['three'])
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
  assert.match(text, /1 page\(s\) or file\(s\):\n    - text\/a\.txt: the file is gone/)
})

test('#238: an ungated report shows the losses without calling them a failure', () => {
  const text = report(judge([{ page: 'a.html', category: 'mainText', lost: ['x'] }], []), { gated: false })
  assert.doesNotMatch(text, /FAILED/)
  assert.match(text, /not gated/)
})

// The gate closes on structural changes only.

test('#238: a new post is a content change', () => {
  const changes = parseNameStatus(['A\tcontent/posts/x.json', 'M\tdata/comments.json', 'A\timages/blog/linkedin/x.jpg',
    'M\tindex.html', 'M\tpages/blog.html', 'M\tpages/blog/feed.xml', 'A\tpages/blog/x.html', 'M\tsitemap.xml',
    'M\ttext/bundle-8.txt', 'A\ttext/pages-blog-x.txt'].join('\n'))
  assert.equal(structuralReason(changes), null)
})

test('#238: a change to tooling is structural', () => {
  for (const file of ['scripts/build-site.mjs', 'js/main.js', 'content/styles/site/01-tokens.css', 'content/styles/profile.css', 'tests/golden/extract.mjs',
    '.github/workflows/check.yml', 'package.json', 'eleventy.config.js']) {
    assert.match(structuralReason([{ status: 'M', path: file }]), /changes tooling/, file)
  }
})

test('#238: many edited pages are structural; many added pages are not', () => {
  const pages = (status, n) => Array.from({ length: n }, (_, i) => ({ status, path: `pages/blog/p${i}.html` }))
  assert.match(structuralReason(pages('M', 6)), /6 existing pages/)
  assert.equal(structuralReason(pages('M', 5)), null)
  assert.equal(structuralReason(pages('A', 40)), null)
  assert.match(structuralReason(parseNameStatus('R100\ta.html\tb.html\n' + 'D\tpages/x.html\n'.repeat(5))), /existing pages/)
})

// The command line.

test('#238: unknown options and missing values are rejected', () => {
  assert.throws(() => parseArgs(['--expext', 'x']), /unknown option/)
  assert.throws(() => parseArgs(['--expect']), /needs a value/)
  assert.deepEqual(parseArgs(['a', '--expect', 'x y', 'b']).positional, ['a', 'b'])
})

test('#238: the CLI works from a path with a space, and an unknown command is an error', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golden with space-'))
  const here = path.dirname(fileURLToPath(import.meta.url))
  fs.cpSync(path.join(here, '..'), path.join(dir, 'tests'), { recursive: true })
  fs.cpSync(path.join(here, '..', '..', 'scripts', 'site'), path.join(dir, 'scripts', 'site'), { recursive: true }) // what the site is
  fs.symlinkSync(path.join(here, '..', '..', 'node_modules'), path.join(dir, 'node_modules'))
  fs.mkdirSync(path.join(dir, 'site'))
  fs.writeFileSync(path.join(dir, 'site', 'index.html'), '<main><p>Hello.</p></main>')
  const run = (...args) => spawnSync('node', [path.join(dir, 'tests/golden/cli.mjs'), ...args], { encoding: 'utf-8' })

  const recorded = run('record', path.join(dir, 'site'), path.join(dir, 'base.json'))
  assert.equal(recorded.status, 0, recorded.stderr)
  assert.ok(fs.existsSync(path.join(dir, 'base.json')))

  fs.writeFileSync(path.join(dir, 'site', 'index.html'), '<main></main>')
  const compared = run('compare', path.join(dir, 'base.json'), path.join(dir, 'site'))
  assert.equal(compared.status, 1)
  assert.match(compared.stdout, /Hello\./)

  assert.equal(run('bogus').status, 2)
  assert.equal(run('record', path.join(dir, 'tests')).status, 2)
  fs.rmSync(dir, { recursive: true })
})
