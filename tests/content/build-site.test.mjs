import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'
import { execFileSync } from 'node:child_process'
import { build, loadPosts, loadStyles, main, parseArgs, prepareOutput, renderSite, MARKER } from '../../scripts/build-site.mjs'
import { NOT_SERVED } from '../../scripts/site/files.mjs'
import { renderNav, renderPostPage } from '../../scripts/site/post-page.mjs'
import { activeLabelFor, fillPlaces, pagesFor, rootFor, withFrame, withStyles } from '../../scripts/site/frame.mjs'
import { longDate, jsonForScript } from '../../scripts/site/html.mjs'
import { listFiles } from '../lib/site.mjs'
import { builtSite } from '../lib/built.mjs'

// Story #250: one post travels from its content file through every stage into the built site.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const NAV = fs.readFileSync(path.join(REPO, 'scripts/nav-snippet.html'), 'utf-8')

const POST = {
  slug: 'a-post', title: 'Tom & "Jerry" <live>', description: 'What it "is" & <why>.', date: '2026-01-05', lang: 'en',
  tags: ['GenAI', 'R&D'], image: 'images/a.jpg', imageAlt: 'A "cat"', series: 'ralf',
}
const page = (overrides = {}) => renderPostPage({
  post: POST, body: '            <div class="article-content">\n                <p>Body.</p>\n            </div>\n', hero: { width: 1200, height: 800 }, navSnippet: NAV, year: 2026, ...overrides,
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
  assert.equal($('time.article-date').text(), '5 January 2026')
  assert.equal(cheerio.load(page({ post: { ...POST, lang: 'de' } }))('time.article-date').text(), '5. Januar 2026')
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
  const body = '            <div class="article-content">\n                <p class="lead">Raw <em>HTML</em> &amp; {{ braces }}</p>\n            </div>\n            <aside class="series-info">More</aside>\n'
  const html = page({ body })
  assert.ok(html.includes(`            </figure>\n\n${body}\n            <footer class="article-footer">`))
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
  assert.equal(ralf('nav.article-nav .back-link').text(), '← Back to Blog')
  assert.equal(cheerio.load(page({ post: { ...POST, lang: 'de' } }))('.back-link').text(), '← Zurück zum Blog')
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
  // #228: the labels follow the language of the page; the active entry is named by its German label.
  assert.match(nav, />Über mich<\/a>/)
  const english = renderNav(NAV, '../../', 'Vorträge', 'en')
  assert.match(english, /<a href="\.\.\/\.\.\/pages\/talks\.html" class="active">Talks<\/a>/)
  assert.doesNotMatch(english, /Über mich|Kontakt|data-en/)
  assert.throws(() => renderNav(NAV, '../../', 'Vorträge', 'fr'), /no texts for the language "fr"/)
})

test('#250: dates come from the string, in every time zone', () => {
  const zone = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'
  try {
    assert.equal(longDate('2026-01-01', 'de'), '1. Januar 2026')
    assert.equal(longDate('2026-12-31', 'en'), '31 December 2026')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
  assert.ok(!jsonForScript({ a: '</script>' }, '').includes('</script>'))
})

test('#250 AC: the built site holds every file of the site; pages come from the layout, the rest is copied byte for byte', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'))
  try {
    const { generated, copied } = await build(REPO, out)
    const posts = loadPosts(REPO).map(({ post }) => `pages/blog/${post.slug}.html`)
    assert.ok(posts.includes('pages/blog/genai-guide.html'))
    const sources = listFiles(REPO).filter((file) => !NOT_SERVED.has(file))
    const built = listFiles(out)
    // Every page that marks a place for the frame passes through the build. Generated without a source file:
    // the posts, the blog index, the feed, the sitemap and the text versions.
    const withMenu = sources.filter((file) => file.endsWith('.html') && fs.readFileSync(path.join(REPO, file), 'utf-8').includes('<!-- site:navbar -->'))
    assert.ok(withMenu.length > 20)
    const texts = built.filter((file) => file.startsWith('text/'))
    assert.ok(texts.length > posts.length)
    // … what the conference cards open, the lighter variants of the images (#222), and a page without menu whose images became variants.
    const variants = built.filter((file) => file.startsWith('v/'))
    assert.ok(variants.length > 100 && variants.every((file) => /^v\/images\/.+\.(png|jpe?g)\.\d+\.(webp|jpg)$/.test(file)))
    const lighter = sources.filter((file) => file.endsWith('.html') && !withMenu.includes(file) && !fs.readFileSync(path.join(out, file)).equals(fs.readFileSync(path.join(REPO, file))))
    assert.equal(generated, withMenu.length + posts.length + 4 + texts.length + variants.length + lighter.length)
    assert.equal(copied, sources.length - withMenu.length - lighter.length)
    assert.deepEqual(built, [...new Set([...sources, ...posts, 'pages/blog.html', 'pages/blog/feed.xml', 'sitemap.xml', 'data/conference-details.json', ...texts, ...variants])].sort())
    for (const file of sources.filter((name) => !withMenu.includes(name) && !lighter.includes(name))) {
      assert.ok(fs.readFileSync(path.join(out, file)).equals(fs.readFileSync(path.join(REPO, file))), file)
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true })
  }
})

test('#250: every tracked file outside tooling and content source is part of the built site', () => {
  // The walk decides what is deployed; git knows what belongs to the site. A folder the walk skips by name shows up here.
  const tooling = /^(\.|scripts\/|docs\/|tests\/|content\/|node_modules\/)/
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }).split('\0')
    .filter((file) => file && !tooling.test(file) && !NOT_SERVED.has(file))
  const site = new Set(listFiles(REPO))
  assert.deepEqual(tracked.filter((file) => !site.has(file)), [])
})

test('#253 AC: the repository contains no generated file', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)
  const posts = new Set(loadPosts(REPO).map(({ post }) => `pages/blog/${post.slug}.html`))
  const generated = tracked.filter((file) => posts.has(file) || file.startsWith('text/') || ['pages/blog.html', 'pages/blog/feed.xml', 'sitemap.xml'].includes(file))
  assert.deepEqual(generated, [])
  // A page in pages/blog/ without a record would be deployed, but missing from index and feed.
  assert.deepEqual(tracked.filter((file) => file.startsWith('pages/blog/')), ['pages/blog/index.html'])
  // A hand-written page holds places for menu bar and footer, not the frame itself; the home page a place for its button.
  for (const file of tracked.filter((name) => name.endsWith('.html') && !/^(content|tests|docs|scripts)\//.test(name))) {
    const html = fs.readFileSync(path.join(REPO, file), 'utf-8')
    assert.doesNotMatch(html, /class="nav-links"|class="navbar"|class="footer"/, file)
  }
  // The dark-factory pages carry a button of their own, written by hand; the one of the home page is built.
  assert.doesNotMatch(fs.readFileSync(path.join(REPO, 'index.html'), 'utf-8'), /<talk-it-over/)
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

// A small repository of its own: valid content, one generated post.
function tempRepo(record = {}) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    fs.writeFileSync(path.join(repo, file), typeof text === 'string' ? text : JSON.stringify(text))
  }
  write('data/talks.json', [])
  write('data/conferences.json', [])
  write('data/tags.json', [{ name: 'GenAI' }])
  write('data/characters.json', JSON.parse(fs.readFileSync(path.join(REPO, 'data/characters.json'), 'utf-8')))
  write('scripts/nav-snippet.html', NAV)
  write('images/drawing.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>')
  fs.mkdirSync(path.join(repo, 'images'), { recursive: true })
  fs.copyFileSync(path.join(REPO, 'images/blog/elfi/avatar-elfi.png'), path.join(repo, 'images/photo.png'))
  write('content/posts/a.json', {
    slug: 'a', title: 'A', description: 'About A, in enough words to satisfy the schema of a post record.', date: '2031-02-03', lang: 'en',
    tags: ['GenAI'], image: 'images/photo.png', imageAlt: 'A photo', series: 'ralf', ...record,
  })
  write('content/posts/a.html', '            <div class="article-content">\n                <p>Body.</p>\n            </div>\n')
  write('index.html', '<html><head><title>Home</title></head><body><main>\n  <!-- talkitover:start -->\n  <!-- talkitover:end -->\n</main></body></html>\n')
  return { repo, write, remove: () => fs.rmSync(repo, { recursive: true, force: true }) }
}

test('#250: the year of the copyright line comes from the newest post, so a build is repeatable', async () => {
  const { repo, remove } = tempRepo()
  try {
    const pages = new Map((await renderSite(repo)).map((page) => [page.file, page.html]))
    assert.ok(pages.get('pages/blog/a.html').includes('<span class="current-year">2031</span>'))
    assert.deepEqual([...pages.keys()], ['pages/blog/a.html', 'pages/blog.html', 'pages/blog/feed.xml', 'data/conference-details.json',
      'sitemap.xml', 'text/index.txt', 'text/pages-blog.txt', 'text/pages-blog-a.txt', 'index.html'])
    assert.deepEqual((await renderSite(repo)).map((page) => page.html), [...pages.values()])
  } finally {
    remove()
  }
})

test('#250: a record that breaks the schema never reaches a page', async () => {
  const { repo, remove } = tempRepo({ lang: 'en"><script>alert(1)</script>' })
  try {
    await assert.rejects(renderSite(repo), /Content is not valid/)
    await assert.rejects(main([], repo), /Content is not valid/)
    assert.ok(!fs.existsSync(path.join(repo, '_site')))
  } finally {
    remove()
  }
})

test('#250: without the schema the layout still escapes slug and image, and refuses an unknown language or an impossible date', () => {
  const html = page({ post: { ...POST, slug: 'a"b' } })
  assert.throws(() => page({ post: { ...POST, lang: 'e"n' } }), /language/)
  assert.ok(html.includes('href="https://rdmueller.github.io/pages/blog/a&quot;b.html"'))
  assert.throws(() => page({ post: { ...POST, date: '2026-13-45' } }), /is no date/)
  assert.throws(() => page({ post: { ...POST, date: '2026-01-05"x' } }), /is no date/)
  const image = page({ post: { ...POST, image: 'images/a"b.jpg' } })
  assert.ok(image.includes('src="../../images/a&quot;b.jpg"'))
  assert.ok(image.includes('content="https://rdmueller.github.io/images/a&quot;b.jpg"'))
  assert.ok(page().includes('<meta name="description" content="What it &quot;is&quot; &amp; &lt;why&gt;.">'))
})

test('#250: a field the layout does not render stops the build by name', () => {
  assert.throws(() => page({ post: { ...POST, comments: [] } }), /does not render the field\(s\) comments yet/)
})

test('#251: subtitle, LinkedIn button, caption, link and style of a post are rendered from its content files', () => {
  const full = { ...POST, subtitle: 'Sub & title', linkedin: 'https://www.linkedin.com/posts/x?a=1&b=2', imageCaption: 'A <caption>', imageLink: 'https://youtu.be/x' }
  const $ = cheerio.load(page({ post: full, style: '        .mine { color: red; }\n' }))
  assert.equal($('.article-header h1 + p.article-subtitle').text(), 'Sub & title')
  assert.equal($('.article-footer .article-tags + .article-discuss a').attr('href'), full.linkedin)
  assert.equal($('.article-discuss a').text().trim(), '💬 Discuss on LinkedIn')
  assert.equal($('.article-hero > a').attr('href'), 'https://youtu.be/x')
  assert.equal($('.article-hero > a > img').length, 1)
  assert.equal($('.article-hero figcaption').text(), 'A <caption>')
  assert.equal($('head style').text().trim(), '.mine { color: red; }')
  assert.equal(cheerio.load(page({ post: { ...full, lang: 'de' } }))('.article-discuss a').text().trim(), '💬 Auf LinkedIn diskutieren')
  const plain = cheerio.load(page())
  assert.equal(plain('.article-subtitle, .article-discuss, figcaption, head style').length, 0)
  assert.throws(() => page({ style: 'a{}</style><script>' }), /must not contain/)
})

test('#251: a post whose image is for index and previews only shows no hero, but keeps the image meta', () => {
  const $ = cheerio.load(page({ post: { ...POST, imageInArticle: false } }))
  assert.equal($('.article-hero').length, 0)
  assert.equal($('meta[property="og:image"]').attr('content'), 'https://rdmueller.github.io/images/a.jpg')
})

test('#251: a post with an SVG hero is shared with a raster picture; JSON-LD keeps the hero', () => {
  const $ = cheerio.load(page({ post: { ...POST, image: 'images/drawing.SVG' }, hero: null }))
  assert.equal($('meta[property="og:image"]').attr('content'), 'https://rdmueller.github.io/images/ralf-mueller.jpg')
  assert.equal($('meta[name="twitter:image"]').attr('content'), 'https://rdmueller.github.io/images/ralf-mueller.jpg')
  assert.equal(JSON.parse($('script[type="application/ld+json"]').text()).image, 'https://rdmueller.github.io/images/drawing.SVG')
  assert.equal($('.article-hero img').attr('src'), '../../images/drawing.SVG')
  assert.ok(fs.existsSync(path.join(REPO, 'images/ralf-mueller.jpg')))
})

test('#251: a language the layout has no texts for is an error, not English', () => {
  assert.throws(() => page({ post: { ...POST, lang: 'fr' } }), /language "fr"/)
  assert.throws(() => longDate('2026-01-05', 'fr'), /no date format for the language "fr"/)
  assert.equal(cheerio.load(page({ post: { ...POST, series: 'elfi' } }))('.back-link').text(), "← Back to Elfi's Corner")
  assert.equal(cheerio.load(page({ style: '  \n' }))('head style').length, 0)
  assert.throws(() => page({ style: 'a{}</STYLE>' }), /must not contain/)
})

test('#251: a record without body, and a body or CSS without record, stop the build by name; a post reads its own CSS', async () => {
  const { repo, write, remove } = tempRepo()
  try {
    write('content/posts/a.css', '        .mine { color: red; }\n')
    assert.equal(loadPosts(repo)[0].style, '        .mine { color: red; }\n')
    assert.ok((await renderSite(repo))[0].html.includes('<style>\n        .mine { color: red; }\n    </style>'))
    write('content/posts/orphan.css', 'a{}')
    assert.throws(() => loadPosts(repo), /content\/posts\/orphan\.css: no record content\/posts\/orphan\.json/)
    fs.rmSync(path.join(repo, 'content/posts/orphan.css'))
    fs.rmSync(path.join(repo, 'content/posts/a.html'))
    assert.throws(() => loadPosts(repo), /content\/posts\/a\.json: no body content\/posts\/a\.html/)
  } finally {
    remove()
  }
})

test('#251 AC: every post of the site is generated: record, body and page exist for each', () => {
  const generated = new Set(loadPosts(REPO).map(({ post }) => post.slug))
  const records = fs.readdirSync(path.join(REPO, 'content/posts')).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
  assert.deepEqual(records.filter((slug) => !generated.has(slug)), [])
  assert.ok(records.length >= 101)
})

test('#250: the hero of a raster image carries its size, an SVG none; a missing image is an error', async () => {
  for (const [image, sized] of [['images/photo.png', true], ['images/drawing.svg', false]]) {
    const { repo, remove } = tempRepo({ image, imageAlt: 'x' })
    try {
      const [{ html }] = await renderSite(repo)
      assert.equal(/<img src="\.\.\/\.\.\/images\/[^"]+" width="\d+" height="\d+" alt="x">/.test(html), sized, image)
    } finally {
      remove()
    }
  }
  for (const image of ['images/none.png', 'images/none.svg']) {
    const { repo, remove } = tempRepo({ image, imageAlt: 'x' })
    try {
      await assert.rejects(renderSite(repo), /the image does not exist/)
    } finally {
      remove()
    }
  }
})

test('#250: the build empties only a directory it wrote itself, and never the repository', async () => {
  const { repo, write, remove } = tempRepo()
  try {
    assert.throws(() => prepareOutput(repo, repo), /must not be or contain the repository/)
    assert.throws(() => prepareOutput(repo, path.dirname(repo)), /must not be or contain the repository/)
    assert.throws(() => prepareOutput(repo, path.join(repo, 'images')), /refusing to delete/)
    assert.throws(() => prepareOutput(repo, path.join(repo, 'index.html')), /is no directory/)
    assert.ok(fs.existsSync(path.join(repo, 'images/photo.png')))
    const out = path.join(repo, '_site')
    await build(repo, out)
    assert.ok(fs.existsSync(path.join(out, MARKER)))
    assert.ok(fs.readFileSync(path.join(out, 'images/photo.png')).equals(fs.readFileSync(path.join(repo, 'images/photo.png'))))
    fs.writeFileSync(path.join(out, 'old.html'), 'left over')
    await build(repo, out) // a second build removes what the first left
    assert.ok(!fs.existsSync(path.join(out, 'old.html')))
    assert.ok(fs.existsSync(path.join(out, 'pages/blog/a.html')))
    write('_site/x', '')
    fs.rmSync(path.join(out, MARKER))
    await assert.rejects(build(repo, out), /refusing to delete/)
  } finally {
    remove()
  }
})

test('#250: an unknown argument or --out without a directory is an error, not a build', () => {
  assert.deepEqual(parseArgs([]), { out: '_site' })
  assert.deepEqual(parseArgs(['--out', 'x']), { out: 'x' })
  assert.throws(() => parseArgs(['--check']), /Unknown or incomplete argument "--check"/)
  assert.throws(() => parseArgs(['--chekc']), /Unknown or incomplete argument "--chekc"/)
  assert.throws(() => parseArgs(['--out']), /Unknown or incomplete argument "--out"/)
  assert.throws(() => parseArgs(['--out', '--check']), /Unknown or incomplete/)
})

// Story #253: the menu of every page comes from the build.

test('#253: a page marks its own entry of the menu and reaches the root from its depth', () => {
  const cases = { 'index.html': [undefined, ''], '404.html': [undefined, '/'], 'pages/manifesto.de.html': ['Manifest', '../'],
    'pages/blog.html': ["Ralf's Corner", '../'], 'pages/blog/elfi-nap.html': ["Elfi's Corner", '../../'], 'pages/blog/a.html': ["Ralf's Corner", '../../'],
    'pages/elfi.html': ["Elfi's Corner", '../'], 'pages/profiles/elfi.html': ["Elfi's Corner", '../../'], 'pages/talks.html': ['Vorträge', '../'],
    'pages/vortragsangebot.html': ['Vorträge', '../'], 'pages/talks/x.html': ['Vorträge', '../../'], 'dark-factory/en/index.html': ['Vorträge', '../../'],
    'pages/impressum.html': [undefined, '../'] }
  for (const [file, [label, root]] of Object.entries(cases)) {
    assert.equal(activeLabelFor(file), label, file)
    assert.equal(rootFor(file), root, file)
  }
})

const SOURCE = (lang, footer = '<!-- site:footer -->') => `<html lang="${lang}"><body>
    <!-- site:navbar -->
    <main><ul><li>Kept $& as it is</li></ul></main>
    ${footer}
</body></html>`

test('#253: a hand-written page gets menu bar and footer of the site in the places it marks; the rest stays', () => {
  const out = withFrame(SOURCE('de'), { navSnippet: NAV, file: 'pages/talks/x.html', year: 2031 })
  const $ = cheerio.load(out)
  assert.equal($('nav.navbar .nav-links a.active').text(), 'Vorträge')
  assert.equal($('nav.navbar .nav-links a').first().attr('href'), '../../index.html#about')
  assert.equal($('nav.navbar .logo').attr('href'), '../../index.html')
  assert.equal($('.mobile-menu-btn').attr('aria-label'), 'Menü öffnen')
  assert.equal($('footer.footer p').text(), '© 2031 Ralf D. Müller. Alle Rechte vorbehalten.')
  assert.deepEqual($('footer.footer a').map((_, a) => $(a).attr('href')).get(), ['../impressum.html', '../datenschutz.html'])
  assert.equal($('main').html(), '<ul><li>Kept $&amp; as it is</li></ul>')
  assert.doesNotMatch(out, /site:navbar|site:footer/)
  assert.equal(withFrame(out, { navSnippet: NAV, file: 'pages/talks/x.html', year: 2031 }), out)
  assert.equal(withFrame('<p>no frame</p>', { navSnippet: NAV, file: 'a.html', year: 2031 }), '<p>no frame</p>')
})

test('#227: the first link of a framed page skips the menu and leads to its <main>, in the language of the page', () => {
  const frame = { navSnippet: NAV, file: 'pages/a.html', year: 2031 }
  const de = cheerio.load(withFrame(SOURCE('de'), frame))
  assert.equal(de('body a').first().attr('class'), 'skip-link')
  assert.equal(de('body a').first().text(), 'Zum Inhalt springen')
  assert.equal(de('main').attr('id'), de('body a').first().attr('href').slice(1))
  assert.equal(cheerio.load(withFrame(SOURCE('en'), frame))('.skip-link').text(), 'Skip to content')
  assert.equal(cheerio.load(withFrame(SOURCE('de').replace('<main>', '<main class="page-content">'), frame))('main#main').attr('class'), 'page-content')
  assert.throws(() => withFrame(SOURCE('de').replace('<main>', '<main id="own">'), frame), /<main> carries no id of its own/)
  assert.throws(() => withFrame(SOURCE('de').replace('<main>', "<main ID='own'>"), frame), /<main> carries no id of its own/)
  assert.throws(() => withFrame(SOURCE('de').replace(/<main>[\s\S]*<\/main>/, '<div></div>'), frame), /has one <main>, this one has 0/)
  assert.throws(() => withFrame(SOURCE('de').replace('</main>', '</main><main></main>'), frame), /has one <main>, this one has 2/)
  // Attributes pass as they are, and an element that only starts like <main> is none.
  assert.match(withFrame(SOURCE('de').replace('<main>', () => '<main data-x="$&">'), frame), /<main id="main" data-x="\$&">/)
  assert.throws(() => withFrame(SOURCE('de').replace(/<main>[\s\S]*<\/main>/, '<main-teaser></main-teaser>'), frame), /this one has 0/)
  const post = cheerio.load(page())
  assert.equal(post('body a').first().attr('href'), '#main')
  assert.equal(post('main#main').length, 1)
})

test('#253: the language of the page decides the language of its frame; a page may add a credit to the footer', () => {
  const en = cheerio.load(withFrame(SOURCE('en'), { navSnippet: NAV, file: 'pages/elfi.html', year: 2031 }))
  assert.equal(en('.mobile-menu-btn').attr('aria-label'), 'Open menu')
  assert.equal(en('footer.footer p').text(), '© 2031 Ralf D. Müller. All rights reserved.')
  const home = cheerio.load(withFrame(SOURCE('de', '<!-- site:footer Foto: Johannes Schäfer. -->'), { navSnippet: NAV, file: 'index.html', year: 2031 }))
  assert.equal(home('footer.footer p').text(), '© 2031 Ralf D. Müller. Alle Rechte vorbehalten. Foto: Johannes Schäfer.')
  assert.throws(() => withFrame(SOURCE('fr'), { navSnippet: NAV, file: 'a.html', year: 2031 }), /no texts for the language "fr"/)
  assert.throws(() => withFrame('<html><body>\n<!-- site:navbar -->\n<!-- site:footer -->\n</body></html>', { navSnippet: NAV, file: 'a.html', year: 2031 }), /names no language/)
  // The posts follow the same rule.
  assert.equal(cheerio.load(page())('footer.footer p').text(), '© 2026 Ralf D. Müller. All rights reserved.')
  assert.equal(cheerio.load(page({ post: { ...POST, lang: 'de' } }))('.mobile-menu-btn').attr('aria-label'), 'Menü öffnen')
})

test('#253: a page that marks one place only, a place twice or a misspelled place stops the build', async () => {
  const frame = { navSnippet: NAV, file: 'a.html', year: 2031 }
  assert.throws(() => withFrame('<html lang="de"><body>\n<!-- site:navbar -->\n</body></html>', frame), /marks both places/)
  assert.throws(() => withFrame('<html lang="de"><body><!-- site:navbar -->\n<!-- site:footer -->\n</body></html>', frame), /marks both places/)
  assert.throws(() => withFrame(SOURCE('de').replace('<main>', '<!-- site:navbar -->\n<main>'), frame), /twice, misspelled or unknown: <!-- site:navbar -->/)
  assert.throws(() => withFrame(SOURCE('de', '<!-- site:footer -->\n<!--  site:footer -->'), frame), /twice, misspelled or unknown/)
  assert.throws(() => withFrame(SOURCE('de').replace('<main>', '<main><!-- site:talsk -->'), frame), /unknown: <!-- site:talsk -->/)
  const { repo, write, remove } = tempRepo()
  try {
    write('pages/talks.html', '<html lang="de"><head><title>T</title></head><body>\n<!-- site:navbar -->\n</body></html>')
    await assert.rejects(renderSite(repo), /pages\/talks\.html: a page marks both places/)
  } finally {
    remove()
  }
})

test('#253 AC: every page of the built site has one menu bar and one footer, and no place is left', async () => {
  const pages = (await renderSite(REPO)).filter((page) => page.file.endsWith('.html'))
  assert.ok(pages.length > 120)
  for (const { file, html } of pages) {
    const $ = cheerio.load(html)
    assert.equal($('nav.navbar').length, 1, file)
    assert.equal($('footer.footer').length, 1, file)
    assert.equal($('nav.navbar .nav-links li').length, 8, file)
    assert.doesNotMatch(html, /site:navbar|site:footer/, file)
  }
})

test('#253: the footer reaches the legal pages from every depth', () => {
  const cases = { 'index.html': 'pages/', '404.html': '/pages/', 'pages/talks.html': '', 'pages/talks/x.html': '../', 'pages/blog/a.html': '../', 'dark-factory/en/index.html': '../../pages/', 'dark-factory/index.html': '../pages/' }
  for (const [file, pages] of Object.entries(cases)) assert.equal(pagesFor(file), pages, file)
})

test('#253 AC: a new entry in the one menu file reaches every page with the next build', async () => {
  const { repo, write, remove } = tempRepo()
  try {
    write('pages/talks.html', '<html lang="de"><head><title>Talks</title></head><body>\n<!-- site:navbar -->\n<main><p>Talks.</p></main>\n<!-- site:footer -->\n</body></html>')
    write('index.html', '<html lang="de"><head><title>Home</title></head><body>\n<!-- site:navbar -->\n<main>\n  <!-- talkitover:start -->\n  <!-- talkitover:end -->\n</main>\n<!-- site:footer -->\n</body></html>\n')
    write('scripts/nav-snippet.html', NAV.replace('</ul>', '    <li><a href="{ROOT}pages/new.html" data-en="Brand new">Brand neu</a></li>\n            </ul>'))
    const pages = new Map((await renderSite(repo)).map((page) => [page.file, page.html]))
    // The post is English, the other pages German: each shows the entry in its language.
    for (const [file, href, label] of [['index.html', 'pages/new.html', 'Brand neu'], ['pages/talks.html', '../pages/new.html', 'Brand neu'],
      ['pages/blog.html', '../pages/new.html', 'Brand neu'], ['pages/blog/a.html', '../../pages/new.html', 'Brand new']]) {
      assert.equal(cheerio.load(pages.get(file))(`.nav-links a:contains("${label}")`).attr('href'), href, file)
    }
    assert.doesNotMatch([...pages.values()].join(''), /data-en/)
    assert.equal(cheerio.load(pages.get('pages/talks.html'))('.nav-links a.active').text(), 'Vorträge')
    // The home page is one page: with the menu and with its button.
    assert.equal(cheerio.load(pages.get('index.html'))('talk-it-over').length, 1)
    assert.equal([...pages.keys()].filter((file) => file === 'index.html').length, 1)
    // A page whose entry the menu no longer has stops the build, by name.
    write('scripts/nav-snippet.html', NAV.replace('>Vorträge</a>', '>Talks</a>'))
    await assert.rejects(renderSite(repo), /pages\/talks\.html: the menu has no entry "Vorträge"/)
    // An entry without its English label stops the build.
    write('scripts/nav-snippet.html', NAV.replace('</ul>', '    <li><a href="{ROOT}pages/new.html">Neu</a></li>\n            </ul>'))
    await assert.rejects(renderSite(repo), /every entry of the menu names its English label/)
    write('scripts/nav-snippet.html', `<!-- a <ul in a comment -->\n${NAV}\n<p>after</p>`)
    assert.doesNotMatch((await renderSite(repo)).find((page) => page.file === 'pages/talks.html').html, /after|in a comment/)
  } finally {
    remove()
  }
})

test('#223: a place marked twice stops the build; a value is inserted as it is', () => {
  assert.throws(() => fillPlaces('<!-- site:talks -->\n<p><!-- site:talks --></p>', { talks: 'x' }), /<!-- site:talks --> is marked twice/)
  assert.equal(fillPlaces('  <!-- site:talks -->\n<p>Über <!-- site:count --> Vorträge</p>', { talks: '<ul>$&</ul>', count: '7' }), '<ul>$&</ul>\n<p>Über 7 Vorträge</p>')
  assert.equal(fillPlaces('<p>none</p>', { talks: 'x' }), '<p>none</p>')
})

test('#253: a page gets the styles it asks for by name, in the order it names them', () => {
  const styles = { a: '        .a { color: red; }\n', b: '        .b { color: blue; }\n' }
  assert.equal(withStyles('<head>\n    <!-- site:style b a -->\n</head>', styles), '<head>\n    <style>\n        .b { color: blue; }\n        .a { color: red; }\n    </style>\n</head>')
  assert.equal(withStyles('<p>none</p>', styles), '<p>none</p>')
  assert.throws(() => withStyles('<!-- site:style c -->', styles), /no content\/styles\/c\.css/)
  assert.throws(() => withStyles('<!-- site:style a a -->', styles), /"a" twice/)
  assert.throws(() => withStyles('<!-- site:style a -->\n<!-- site:style b -->', styles), /one place for styles/)
  assert.throws(() => withStyles('<head><!-- site:style a --></head>', styles), /one place for styles/)
  assert.equal(withStyles('<!-- site:style a -->', { a: '.a::after { content: "$&"; }' }), '    <style>\n.a::after { content: "$&"; }\n    </style>')
})

test('#253 AC: no hand-written page carries its own <style>, and every rule set is used', () => {
  const pages = listFiles(REPO).filter((file) => file.endsWith('.html') && !file.startsWith('content/'))
  const sources = pages.map((file) => [file, fs.readFileSync(path.join(REPO, file), 'utf-8')])
  assert.deepEqual(sources.filter(([, html]) => /<style[\s>]/.test(html)).map(([file]) => file), [])
  const asked = new Set(sources.flatMap(([, html]) => [...html.matchAll(/<!-- site:style ([^>]*?) -->/g)].flatMap((found) => found[1].split(' '))))
  assert.deepEqual(Object.keys(loadStyles(REPO)).filter((name) => !asked.has(name)), [])
})

// Both builds share .cache/images: this proves the pages reproducible, not the image encoder.
test('#244 INV-09: building twice yields the same site, byte for byte', async () => {
  const first = await builtSite()
  const second = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'))
  try {
    await build(REPO, second)
    const files = listFiles(first)
    assert.deepEqual(listFiles(second), files)
    assert.deepEqual(files.filter((file) => !fs.readFileSync(path.join(first, file)).equals(fs.readFileSync(path.join(second, file)))), [])
  } finally {
    fs.rmSync(second, { recursive: true, force: true })
  }
})

test('#229 AC: the minified style sheet is the one the style sheet yields', () => {
  const fresh = execFileSync(path.join(REPO, 'node_modules/.bin/cleancss'), [path.join(REPO, 'css/style.css')], { encoding: 'utf-8' })
  assert.equal(fs.readFileSync(path.join(REPO, 'css/style.min.css'), 'utf-8'), fresh, 'css/style.min.css is stale: npm run build:css')
})
