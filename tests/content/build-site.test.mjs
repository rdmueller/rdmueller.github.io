import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'
import { build, loadPosts, stalePages } from '../../scripts/build-site.mjs'
import { renderNav, renderPostPage } from '../../scripts/site/post-page.mjs'
import { germanDate, jsonForScript } from '../../scripts/site/html.mjs'
import { listFiles } from '../lib/site.mjs'

// Story #250: one post travels from its content file through every stage into the built site.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const NAV = fs.readFileSync(path.join(REPO, 'scripts/nav-snippet.html'), 'utf-8')

const POST = {
  slug: 'a-post', title: 'Tom & "Jerry" <live>', description: 'What it is & why.', date: '2026-01-05', lang: 'en',
  tags: ['GenAI', 'R&D'], image: 'images/a.jpg', imageAlt: 'A "cat"', series: 'ralf',
}
const page = (overrides = {}) => renderPostPage({
  post: POST, body: '                <p>Body.</p>\n', hero: { width: 1200, height: 800 }, navSnippet: NAV, year: 2026, ...overrides,
})

test('#250: every place of the page states the value of the record', () => {
  const $ = cheerio.load(page())
  const title = 'Tom & "Jerry" <live> | Ralf D. Müller'
  const url = 'https://rdmueller.github.io/pages/blog/a-post.html'
  assert.equal($('html').attr('lang'), 'en')
  assert.equal($('title').text(), title)
  assert.equal($('meta[property="og:title"]').attr('content'), title)
  assert.equal($('meta[name="twitter:title"]').attr('content'), title)
  for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
    assert.equal($(selector).attr('content'), POST.description, selector)
  }
  assert.equal($('link[rel="canonical"]').attr('href'), url)
  assert.equal($('meta[property="og:url"]').attr('content'), url)
  assert.equal($('meta[property="og:image"]').attr('content'), 'https://rdmueller.github.io/images/a.jpg')
  assert.equal($('h1').text(), POST.title)
  assert.equal($('time.article-date').attr('datetime'), '2026-01-05')
  assert.equal($('time.article-date').text(), '5. Januar 2026')
  assert.equal($('.lang-badge').text(), 'EN')
  assert.deepEqual($('.article-tags .blog-tag').map((_, tag) => $(tag).text()).get(), POST.tags)
  const hero = $('.article-hero img')
  assert.deepEqual([hero.attr('src'), hero.attr('width'), hero.attr('height'), hero.attr('alt')], ['../../images/a.jpg', '1200', '800', 'A "cat"'])
  assert.deepEqual(JSON.parse($('script[type="application/ld+json"]').text()), {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: POST.title, description: POST.description,
    image: 'https://rdmueller.github.io/images/a.jpg', url, datePublished: '2026-01-05', inLanguage: 'en',
    author: { '@type': 'Person', name: 'Ralf D. Müller', url: 'https://rdmueller.github.io/' },
  })
})

test('#250: the body passes through unchanged, and values of the record cannot break out of the markup', () => {
  const body = '                <p class="lead">Raw <em>HTML</em> &amp; {{ braces }}</p>\n                <figure><img src="x.png" alt=""></figure>\n'
  const html = page({ body })
  assert.ok(html.includes(`            <div class="article-content">\n${body}            </div>`))
  assert.ok(html.includes('<h1>Tom &amp; &quot;Jerry&quot; &lt;live&gt;</h1>'))
  assert.ok(html.includes('alt="A &quot;cat&quot;"'))
  assert.ok(html.includes('<span class="blog-tag">R&amp;D</span>'))
  const closing = page({ post: { ...POST, title: '</script><script>alert(1)</script>' } })
  assert.equal(cheerio.load(closing)('script').length, 3) // JSON-LD, GoatCounter, main.js
})

test('#250: a post without image has no hero and no image meta; without comments no comments block', () => {
  const { image, imageAlt, ...bare } = POST
  const $ = cheerio.load(page({ post: bare, hero: null }))
  assert.equal($('.article-hero').length, 0)
  assert.equal($('meta[property="og:image"], meta[name="twitter:image"]').length, 0)
  assert.equal('image' in JSON.parse($('script[type="application/ld+json"]').text()), false)
  assert.equal($('.comments-section').length, 0)
})

test('#250: comments of the post stand above the article footer', () => {
  const characters = { elfi: { id: 'elfi', name: 'Elfi Wang', role: 'Author', avatar: 'images/e.png' } }
  const $ = cheerio.load(page({ comments: [{ author: 'elfi', text: 'Meow.' }], characters }))
  assert.equal($('.comments-section .comment p').text(), 'Meow.')
  assert.equal($('.comments-section').next().attr('class'), 'article-footer')
})

test('#250: the series decides title suffix, active menu entry and back link', () => {
  const ralf = cheerio.load(page())
  assert.equal(ralf('.nav-links a.active').text(), "Ralf's Corner")
  assert.equal(ralf('.back-link').attr('href'), '../blog.html')
  const elfi = cheerio.load(page({ post: { ...POST, series: 'elfi' } }))
  assert.equal(elfi('.nav-links a.active').text(), "Elfi's Corner")
  assert.equal(elfi('.back-link').attr('href'), '../elfi.html')
  assert.ok(elfi('title').text().endsWith(" | Elfi's Corner"))
  assert.throws(() => page({ post: { ...POST, series: 'guest' } }), /no layout for the series "guest"/)
})

test('#250: the menu comes from the one snippet; a missing entry is an error', () => {
  const nav = renderNav(NAV, '../../', "Ralf's Corner")
  assert.ok(nav.startsWith('<ul class="nav-links">'))
  assert.ok(!nav.includes('{ROOT}'))
  assert.equal((nav.match(/class="active"/g) ?? []).length, 1)
  assert.throws(() => renderNav(NAV, '../../', 'No such entry'), /no entry "No such entry"/)
})

test('#250: dates come from the string, in every time zone', () => {
  const zone = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'
  try {
    assert.equal(germanDate('2026-01-01'), '1. Januar 2026')
    assert.equal(germanDate('2026-12-31'), '31. Dezember 2026')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
  assert.ok(!jsonForScript({ a: '</script>' }, '').includes('</script>'))
})

test('#250 AC: the built site holds every file of the site; only generated pages come from the layout', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'))
  try {
    const { generated, copied } = await build(REPO, out)
    const posts = loadPosts(REPO).map(({ post }) => `pages/blog/${post.slug}.html`)
    assert.ok(posts.includes('pages/blog/genai-guide.html'))
    assert.equal(generated, posts.length)
    const tooling = new Set(['package.json', 'package-lock.json', 'lighthouserc.json'])
    const expected = listFiles(REPO).filter((file) => !tooling.has(file))
    assert.deepEqual(listFiles(out), expected) // every other URL of the site still resolves
    assert.equal(copied, expected.length - generated)
    for (const file of expected.filter((name) => name.endsWith('.html') || name.endsWith('.xml') || name.endsWith('.json'))) {
      // Transition: the generated pages are committed too, so the built site equals the repository byte for byte.
      assert.ok(fs.readFileSync(path.join(out, file)).equals(fs.readFileSync(path.join(REPO, file))), file)
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true })
  }
})

test('#250 AC: the generated pages in the repository are what the build generates', async () => {
  assert.deepEqual((await stalePages(REPO)).map((stale) => stale.file), [])
})

test('#250: invalid content stops the build before anything is written; a body without record is named', async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'))
  const out = path.join(repo, '_site')
  try {
    fs.mkdirSync(path.join(repo, 'content/posts'), { recursive: true })
    fs.writeFileSync(path.join(repo, 'content/posts/orphan.html'), '<p>x</p>')
    assert.throws(() => loadPosts(repo), /content\/posts\/orphan\.html: no record content\/posts\/orphan\.json/)
    await assert.rejects(build(repo, out), /Content is not valid/)
    assert.ok(!fs.existsSync(out))
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
})
