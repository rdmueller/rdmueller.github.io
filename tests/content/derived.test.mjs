import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'
import { leftovers, loadPosts, main, renderSite } from '../../scripts/build-site.mjs'
import { datesOf, renderButton, renderSitemap, renderTexts } from '../../scripts/site/derived.mjs'
import { URL_BUDGET } from '../../scripts/talkitover-build.mjs'

// Story #252: sitemap, text versions and the TalkItOver button follow from the pages.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SITE = 'https://rdmueller.github.io/'

const html = (title, main, head = '') => `<html><head><title>${title} | Ralf D. Müller</title>${head}</head><body><nav>Menu</nav><main>${main}</main><footer>Foot</footer></body></html>`
const PAGES = [
  { file: '404.html', html: html('Not found', '<p>Nothing.</p>', '<meta name="robots" content="noindex, follow">') },
  { file: 'index.html', html: html('Home', '<h1>Home</h1>\n    <!-- talkitover:start -->\n    old\n    <!-- talkitover:end -->') },
  { file: 'pages/blog.html', html: html('Blog', '<h1>Blog</h1>') },
  { file: 'pages/blog/index.html', html: html('Redirect', '<p>Moved.</p>', '<meta name="robots" content="noindex">') },
  { file: 'pages/blog/new.html', html: html('New & "shiny"', '<h1>New</h1><p>Text of the new post.</p><ul><li>One</li></ul>', '<script type="application/ld+json">{"datePublished":"1999-01-01"}</script>') },
  { file: 'pages/blog/old.html', html: html('Old', '<p>Old text.</p>') },
  { file: 'pages/principle.html', html: html('Principle', '<p>P.</p>', '<script type="application/ld+json">{"datePublished":"2026-10-03"}</script>') },
]
const POSTS = [{ slug: 'new', date: '2026-05-02' }, { slug: 'old', date: '2025-01-01' }]
const DATES = datesOf(PAGES, POSTS)

test('#252: a post has the date of its record; another page the date it states itself, or none', () => {
  assert.equal(DATES.get('pages/blog/new.html'), '2026-05-02') // not the 1999 of its JSON-LD
  assert.equal(DATES.get('pages/principle.html'), '2026-10-03')
  assert.equal(DATES.has('index.html'), false)
  assert.equal(datesOf([{ file: 'a.html', html: html('A', '', '<script type="application/ld+json">{"datePublished":null}</script>') }], []).size, 0)
  const broken = [{ file: 'a.html', html: html('A', '', '<script type="application/ld+json">{</script>') }]
  assert.throws(() => datesOf(broken, []), /a\.html: the JSON-LD is broken/)
  const vague = [{ file: 'a.html', html: html('A', '', '<script type="application/ld+json">{"datePublished":"May 2026"}</script>') }]
  assert.throws(() => datesOf(vague, []), /a\.html: datePublished is no ISO date/)
})

test('#252: the sitemap lists every page a search engine may list: sections first, then the newest', () => {
  const xml = renderSitemap(PAGES, DATES)
  const $ = cheerio.load(xml, { xml: true })
  assert.deepEqual($('url > loc').map((_, el) => $(el).text()).get(), ['index.html', 'pages/blog.html', 'pages/principle.html', 'pages/blog/new.html', 'pages/blog/old.html'].map((file) => SITE + file))
  assert.deepEqual($('url').map((_, el) => $(el).find('lastmod').text()).get(), ['', '', '2026-10-03', '2026-05-02', '2025-01-01'])
  assert.doesNotMatch(xml, /404|blog\/index/)
  // Any robots meta that says noindex counts, however it is written.
  const shy = (head) => renderSitemap([{ file: 'a.html', html: html('A', '', head) }], new Map())
  assert.doesNotMatch(shy('<meta content="NOINDEX" name="ROBOTS">'), /a\.html/)
  assert.doesNotMatch(shy('<meta name="robots" content="index"><meta name="robots" content="noindex">'), /a\.html/)
  assert.match(shy('<meta name="robots" content="index, follow">'), /a\.html/)
  assert.equal(renderSitemap([...PAGES].reverse(), DATES), xml)
})

test('#252: each page has a text version that names the page a person can open', () => {
  const { files } = renderTexts(PAGES, DATES)
  assert.deepEqual(files.map((file) => file.file), ['text/index.txt', 'text/pages-blog.txt', 'text/pages-principle.txt', 'text/pages-blog-new.txt', 'text/pages-blog-old.txt', 'text/404.txt'])
  const text = files.find((file) => file.file === 'text/pages-blog-new.txt').html
  assert.equal(text, `# New & "shiny"\nPage: ${SITE}pages/blog/new.html\n\n# New\nText of the new post.\n\n- One\n`)
  assert.doesNotMatch(files.map((file) => file.html).join(''), /Menu|Foot/)
})

test('#252 AC: the button names the text versions, the newest post before the older one', () => {
  const { button, named, bundled, length } = renderTexts(PAGES, DATES)
  assert.equal(button.url, `${SITE}text/index.txt`)
  assert.match(button.prompt, new RegExp(`- New & "shiny": ${SITE}text/pages-blog-new\\.txt\\n[^]*- Old: ${SITE}text/pages-blog-old\\.txt`))
  assert.doesNotMatch(button.prompt, /\{pages\}/)
  assert.equal(named, 6)
  assert.deepEqual(bundled, [])
  assert.ok(length < URL_BUDGET)
})

test('#252: pages the prompt cannot name one by one go into bundles, whole', () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ file: `pages/blog/p${String(i).padStart(3, '0')}.html`, html: html(`Post ${i} with a long enough title to fill the prompt`, `<p>${'word '.repeat(400)}</p>`) }))
  const { files, button, named, bundled, length } = renderTexts(many, new Map())
  assert.ok(named < 150 && bundled.length > 1)
  assert.equal(named + bundled.reduce((sum, n) => sum + n, 0), 150)
  assert.ok(length <= URL_BUDGET)
  assert.equal(files.filter((file) => /bundle-\d+\.txt$/.test(file.file)).length, bundled.length)
  assert.match(button.prompt, /- Weitere Seiten 1: https:\/\/rdmueller\.github\.io\/text\/bundle-1\.txt/)
  const bundle = files.find((file) => file.file === 'text/bundle-1.txt').html
  assert.match(bundle, new RegExp(`^# ${SITE} — Bündel 1 von ${bundled.length}\\n\\n> ${bundled[0]} Seiten im Volltext\\.`))
  assert.equal(bundle.match(/^Page: /gm).length, bundled[0])
})

test('#252: the button is a value of the build between the two markers; nothing else of the home page changes', () => {
  const home = PAGES[1].html
  const out = renderButton(home, { url: 'https://x/text/index.txt', prompt: 'Load "it" & <go>\nnow' })
  const $ = cheerio.load(out)
  assert.equal($('talk-it-over').attr('url'), 'https://x/text/index.txt')
  assert.equal($('talk-it-over').attr('prompt'), 'Load "it" & <go>\nnow')
  assert.equal($('script[src="js/talkitover.js"]').attr('defer'), 'defer')
  assert.doesNotMatch(out, /\n\s+old\n/)
  assert.equal(out.replace(/<!-- talkitover:start -->[^]*<!-- talkitover:end -->/, ''), home.replace(/<!-- talkitover:start -->[^]*<!-- talkitover:end -->/, ''))
  assert.equal(renderButton(out, { url: 'https://x/text/index.txt', prompt: 'Load "it" & <go>\nnow' }), out) // building twice changes nothing
  assert.throws(() => renderButton('<html></html>', { url: 'u', prompt: 'p' }), /marker <!-- talkitover:start --> is missing/)
})

test('#252 AC: every post of the repository is in sitemap, text versions and button prompt', async () => {
  const pages = new Map((await renderSite(REPO)).map((page) => [page.file, page.html]))
  const sitemap = pages.get('sitemap.xml')
  const home = cheerio.load(pages.get('index.html'))('talk-it-over')
  const prompt = home.attr('prompt')
  const listed = [...prompt.matchAll(/^- .*: (https:\S+)$/gm)].map((match) => match[1])
  assert.ok(listed.length > 10)
  // Every address the prompt names is a file of the build.
  for (const url of listed) assert.ok(pages.has(url.replace(SITE, '')), url)
  assert.equal(home.attr('url'), listed[0])
  const inBundles = listed.filter((url) => /bundle-/.test(url)).map((url) => pages.get(url.replace(SITE, ''))).join('\n')
  for (const { post } of loadPosts(REPO)) {
    const url = `${SITE}pages/blog/${post.slug}.html`
    assert.ok(sitemap.includes(`<loc>${url}</loc><lastmod>${post.date}</lastmod>`), `${post.slug}: sitemap`)
    const text = `text/pages-blog-${post.slug}.txt`
    assert.ok(pages.get(text)?.includes(`Page: ${url}\n`), `${post.slug}: text version`)
    // The reader's LLM reaches the post: named in the prompt, or inside a bundle the prompt names.
    assert.ok(listed.includes(SITE + text) || inBundles.includes(`Page: ${url}\n`), `${post.slug}: prompt`)
  }
})

test('#252: the folder text/ belongs to the build: a file nobody generates is reported, removed by --sync, and never copied', async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'derived-'))
  const silenced = [console.log, console.error]
  console.log = console.error = () => {}
  try {
    for (const entry of ['content', 'data', 'scripts', 'images', 'pages', 'index.html', '404.html', 'css', 'js', 'favicon.svg']) {
      fs.cpSync(path.join(REPO, entry), path.join(repo, entry), { recursive: true })
    }
    await main(['--sync'], repo)
    await main(['--check'], repo)
    fs.writeFileSync(path.join(repo, 'text/pages-gone.txt'), 'A page that no longer exists.\n')
    assert.deepEqual(leftovers(repo, await renderSite(repo)), ['text/pages-gone.txt'])
    await assert.rejects(main(['--check'], repo), /0 generated page\(s\) stale, 1 left over/)
    await main(['--out', '_site'], repo)
    assert.equal(fs.existsSync(path.join(repo, '_site/text/pages-gone.txt')), false)
    assert.equal(fs.existsSync(path.join(repo, '_site/text/index.txt')), true)
    assert.equal(fs.existsSync(path.join(repo, '_site/sitemap.xml')), true)
    await main(['--sync'], repo)
    assert.equal(fs.existsSync(path.join(repo, 'text/pages-gone.txt')), false)
    await main(['--check'], repo)
  } finally {
    ;[console.log, console.error] = silenced
    fs.rmSync(repo, { recursive: true, force: true })
  }
})
