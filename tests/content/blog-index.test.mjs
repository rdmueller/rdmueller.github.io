import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'
import { loadPosts, renderSite } from '../../scripts/build-site.mjs'
import { postsOfBlog, renderBlogIndex, renderFeed, thumbOf } from '../../scripts/site/blog-index.mjs'
import { renderFooter } from '../../scripts/site/frame.mjs'

// Story #251: the blog index and the feed come from the records of the posts.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const NAV = fs.readFileSync(path.join(REPO, 'scripts/nav-snippet.html'), 'utf-8')

const post = (over) => ({ slug: 'a', title: 'A', description: 'About A.', date: '2026-01-05', lang: 'en',
  tags: ['AI'], image: 'images/blog/linkedin/a.png', imageAlt: 'A', series: 'ralf', ...over })
const POSTS = [
  post({ slug: 'old', date: '2025-12-31', lang: 'de', tags: ['Agentic AI', 'R&D', 'A|B, "C"'], title: 'Tom & "Jerry" <live>', description: 'Was es "ist" & <warum>.' }),
  post({ slug: 'b-same-day', date: '2026-01-05', tags: ['AI'] }),
  post({ slug: 'a-same-day', date: '2026-01-05', tags: ['AI'] }),
  post({ slug: 'elfi-nap', series: 'elfi', date: '2026-02-01', tags: ['Naps'] }),
]
const index = (posts = POSTS, hasFile = () => false) => renderBlogIndex({ posts, navSnippet: NAV, hasFile, year: 2026 })

test('#251: the index lists the posts of the blog, newest first; on one day the slug decides', () => {
  assert.deepEqual(postsOfBlog(POSTS).map((p) => p.slug), ['a-same-day', 'b-same-day', 'old'])
  assert.deepEqual(postsOfBlog([...POSTS].reverse()).map((p) => p.slug), ['a-same-day', 'b-same-day', 'old'])
  const $ = cheerio.load(index())
  assert.deepEqual($('.blog-item h2 a').map((_, a) => $(a).attr('href')).get(), ['blog/a-same-day.html', 'blog/b-same-day.html', 'blog/old.html'])
})

test('#251: an entry states the values of its record, and they cannot break out of the markup', () => {
  const html = index()
  const $ = cheerio.load(html)
  const item = $('.blog-item').last()
  assert.equal(item.find('h2').text(), 'Tom & "Jerry" <live>')
  assert.equal(item.find('.blog-content > p').text(), 'Was es "ist" & <warum>.')
  assert.equal(item.attr('lang'), 'de')
  assert.equal(item.find('.lang-badge').text(), 'DE')
  assert.deepEqual(item.find('.blog-tag').map((_, el) => $(el).text()).get(), ['Agentic AI', 'R&D', 'A|B, "C"'])
  assert.deepEqual([item.find('.day').text(), item.find('.month').text(), item.find('.year').text()], ['31', 'Dez', '2025'])
  assert.equal(item.find('.blog-link').text(), 'Artikel lesen')
  assert.equal($('.blog-item').first().find('.blog-link').text(), 'Read the article')
  assert.doesNotMatch(html, /<live>|<warum>|R&D/)
})

test('#251: the picture of an entry is its thumbnail where one exists, else the image itself', () => {
  assert.equal(thumbOf('images/blog/linkedin/a.png', (file) => file === 'images/blog/linkedin/thumb/a.jpg'), 'images/blog/linkedin/thumb/a.jpg')
  assert.equal(thumbOf('images/blog/linkedin/a.png', () => false), 'images/blog/linkedin/a.png')
  assert.equal(thumbOf('images/blog/a.svg', () => true), 'images/blog/a.svg')
  const img = cheerio.load(index(POSTS, () => true))('.blog-item img').first()
  assert.equal(img.attr('src'), '../images/blog/linkedin/thumb/a.jpg')
  assert.equal(img.attr('alt'), '')
  assert.equal(img.attr('loading'), 'lazy')
})

// Runs the filter script of the page against stand-ins for the buttons and entries.
function filterWith(html, chosen) {
  const $ = cheerio.load(html)
  const script = $('script').last().text()
  const items = $('.blog-item').map((_, el) => ({ dataset: { tags: $(el).attr('data-tags') }, style: {}, href: $(el).find('h2 a').attr('href') })).get()
  const button = (filter) => ({ classList: { contains: () => true, add() {}, remove() {} }, getAttribute: () => filter })
  let listener
  const filters = { addEventListener: (_, fn) => { listener = fn }, querySelectorAll: () => [] }
  vm.runInNewContext(script, { document: { getElementById: () => filters, querySelectorAll: () => items } })
  listener({ target: button(chosen) })
  return items.filter((item) => item.style.display !== 'none').map((item) => item.href)
}

test('#251 AC: the filter shows exactly the posts that carry the chosen tag', () => {
  const html = index()
  const $ = cheerio.load(html)
  assert.deepEqual($('.filter-btn').map((_, b) => $(b).attr('data-filter')).get(), ['all', 'AI', 'Agentic AI', 'A|B, "C"', 'R&D'])
  // "AI" is part of the name "Agentic AI", but another tag.
  assert.deepEqual(filterWith(html, 'AI'), ['blog/a-same-day.html', 'blog/b-same-day.html'])
  assert.deepEqual(filterWith(html, 'Agentic AI'), ['blog/old.html'])
  assert.deepEqual(filterWith(html, 'R&D'), ['blog/old.html'])
  // A name may hold any character, a separator included.
  assert.deepEqual(filterWith(html, 'A|B, "C"'), ['blog/old.html'])
  assert.deepEqual(filterWith(html, 'A'), [])
  assert.equal(filterWith(html, 'all').length, 3)
})

test('#251: the index names the feed, itself as canonical, and the blog as active menu entry', () => {
  const $ = cheerio.load(index())
  assert.equal($('link[rel="alternate"][type="application/atom+xml"]').attr('href'), 'blog/feed.xml')
  assert.equal($('link[rel="canonical"]').attr('href'), 'https://rdmueller.github.io/pages/blog.html')
  assert.equal($('.nav-links a.active').length, 1)
  assert.deepEqual($('footer a').map((_, a) => $(a).attr('href')).get().filter((href) => /impressum|datenschutz/.test(href)), ['impressum.html', 'datenschutz.html'])
})

test('the index shows a link to the feed above the posts', () => {
  const $ = cheerio.load(index())
  const link = $('main .feed-link a')
  assert.equal(link.attr('href'), 'blog/feed.xml')
  assert.match(link.text(), /RSS/)
})

test('the footer links to the feed from every depth, in both languages', () => {
  for (const [pages, lang] of [['', 'de'], ['../', 'en'], ['pages/', 'de'], ['/pages/', 'de']]) {
    const $ = cheerio.load(renderFooter(pages, 2031, lang))
    assert.equal($('.footer-nav a').filter((_, a) => $(a).text().trim() === 'RSS').attr('href'), `${pages}blog/feed.xml`)
  }
})

test('the home page offers the feed to feed readers', () => {
  const $ = cheerio.load(fs.readFileSync(path.join(REPO, 'index.html'), 'utf-8'))
  assert.equal($('head link[rel="alternate"][type="application/atom+xml"]').attr('href'), 'pages/blog/feed.xml')
})

test('#251 AC: the feed is well-formed for titles with & and quotes, and each entry names its language', () => {
  const xml = renderFeed(POSTS)
  const $ = cheerio.load(xml, { xml: true })
  assert.equal($('feed > entry').length, 3)
  const entry = $('feed > entry').last()
  assert.equal(entry.attr('xml:lang'), 'de')
  assert.equal(entry.find('title').text(), 'Tom & "Jerry" <live>')
  assert.equal(entry.find('summary').text(), 'Was es "ist" & <warum>.')
  assert.equal(entry.find('id').text(), 'https://rdmueller.github.io/pages/blog/old.html')
  assert.equal(entry.find('link').attr('href'), 'https://rdmueller.github.io/pages/blog/old.html')
  assert.equal(entry.find('updated').text(), '2025-12-31T00:00:00Z')
  assert.deepEqual(entry.find('category').map((_, el) => $(el).attr('term')).get(), ['Agentic AI', 'R&D', 'A|B, "C"'])
  // The content is HTML inside XML: escaped once for each.
  const content = cheerio.load(entry.find('content').text())
  assert.equal(content('p').first().text(), 'Was es "ist" & <warum>.')
  assert.equal(content('a').text(), 'Artikel lesen')
  assert.equal($('feed > entry').first().attr('xml:lang'), 'en')
  assert.equal($('feed > updated').text(), '2026-01-05T00:00:00Z')
  // No bare ampersand and no raw markup of a record anywhere in the document.
  assert.doesNotMatch(xml, /&(?!amp;|lt;|gt;|quot;)/)
  assert.doesNotMatch(xml, /<live>|<warum>/)
})

test('#251 AC: index and feed of the repository list every post of the blog, and are part of the generated pages', async () => {
  const blog = postsOfBlog(loadPosts(REPO).map(({ post: record }) => record))
  const pages = await renderSite(REPO)
  const html = pages.find((page) => page.file === 'pages/blog.html').html
  const xml = pages.find((page) => page.file === 'pages/blog/feed.xml').html
  const $ = cheerio.load(html)
  assert.deepEqual($('.blog-item h2 a').map((_, a) => $(a).attr('href')).get(), blog.map((p) => `blog/${p.slug}.html`))
  for (const img of $('.blog-item img').get()) assert.ok(fs.existsSync(path.join(REPO, 'pages', $(img).attr('src'))), $(img).attr('src'))
  const feed = cheerio.load(xml, { xml: true })
  assert.deepEqual(feed('entry > id').map((_, el) => feed(el).text()).get(), blog.map((p) => `https://rdmueller.github.io/pages/blog/${p.slug}.html`))
  assert.doesNotMatch(xml, /&(?!amp;|lt;|gt;|quot;)/)
})

test('#251: without posts the index offers only "Alle" and the feed has no entry', () => {
  const $ = cheerio.load(index([]))
  assert.deepEqual($('.filter-btn').map((_, b) => $(b).attr('data-filter')).get(), ['all'])
  assert.equal($('.blog-item').length, 0)
  const feed = cheerio.load(renderFeed([]), { xml: true })
  assert.equal(feed('entry').length, 0)
  assert.equal(feed('feed > updated').text(), '1970-01-01T00:00:00Z')
})

test('#251: an image outside the LinkedIn pictures, an SVG too, is shown as it is', () => {
  const $ = cheerio.load(index([post({ image: 'images/blog/a.svg' })], () => true))
  assert.equal($('.blog-item img').attr('src'), '../images/blog/a.svg')
})
