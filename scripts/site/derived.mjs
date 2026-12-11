/**
 * What follows from the pages of the site: the sitemap, the text versions for
 * the reader's LLM, and the TalkItOver button of the home page. (Story #252)
 *
 * Every function takes the pages as values and returns text. None reads a file,
 * and none writes into a source.
 */
import * as cheerio from 'cheerio'
import { chooseShape, contentOf, promptFrom, providerUrlLength, slugOf, titleOf } from '../talkitover-build.mjs'
import { SITE_URL } from './frame.mjs'

/** The most important pages first, as in the menu. The rest follows by date. */
const SITEMAP_FIRST = ['index.html', 'pages/manifesto.html', 'pages/manifesto.de.html', 'pages/blog.html', 'pages/elfi.html', 'pages/talks.html',
  'pages/vortragsangebot.html', 'pages/hhgdac.html', 'pages/eichhorsts-principle.html', 'pages/impressum.html', 'pages/datenschutz.html']

/** Pages that answer a question about the site itself, the most important first. */
const TEXT_FIRST = ['index.html', 'pages/manifesto.html', 'pages/blog.html', 'pages/elfi.html', 'pages/talks.html', 'pages/hhgdac.html']
/** A redirect stub is no page to read. */
const NO_TEXT = new Set(['pages/blog/index.html'])
export const TEXT_DIR = 'text/'
// .txt, not .md: GitHub Pages serves .md as text/markdown, which ChatGPT does not load.
const EXT = '.txt'
const TITLE_SUFFIX = / \| Ralf D\. Müller$/

/** First code block of https://raifdmueller.github.io/talkitover/prompts/site.md (site@1). */
const PROSE = `Load {url}. That is one page of a site, as plain text.

Your fetch tool may refuse a link it only found inside a document it fetched,
so every URL you might need is here in my message instead. Each file is one
page as text and names the address a person can open at the top.

{pages}

When I ask for a link, give me the page a person can open — each file names it
under "Page:" — never the .txt file you read from.

Ask what I am looking for before you fetch anything. Then fetch what matches,
read it, and answer from what you read. Keep it short and name the page each
answer came from.

If nothing here fits, say so — do not answer from memory and do not go looking
elsewhere.`

const rankIn = (list) => (file) => (list.indexOf(file) === -1 ? list.length : list.indexOf(file))
const byRankThenDate = (rank, dates) => (a, b) =>
  rank(a.file) - rank(b.file) || (dates.get(b.file) ?? '').localeCompare(dates.get(a.file) ?? '') || (SITE_URL + a.file).localeCompare(SITE_URL + b.file)

/**
 * The date of each page that has one: a post has the date of its record. Any
 * other page has the date it states itself in its JSON-LD, or none: no date is
 * more honest than a guessed one.
 */
export function datesOf(pages, posts) {
  const dates = new Map(posts.map((post) => [`pages/blog/${post.slug}.html`, post.date]))
  for (const { file, html } of pages) {
    if (dates.has(file)) continue
    const ld = cheerio.load(html)('script[type="application/ld+json"]').first().text()
    if (!ld) continue
    let date
    try {
      date = JSON.parse(ld).datePublished
    } catch (cause) {
      throw new Error(`${file}: the JSON-LD is broken`, { cause })
    }
    if (!date) continue
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${file}: datePublished is no ISO date`)
    dates.set(file, date)
  }
  return dates
}

function refusesRobots(html) {
  const $ = cheerio.load(html)
  return $('meta').toArray().some((meta) => /^robots$/i.test($(meta).attr('name') ?? '') && /noindex/i.test($(meta).attr('content') ?? ''))
}

/** The address of a page: an index.html is its folder, as its canonical says. */
export const addressOf = (file) => SITE_URL + file.replace(/(^|\/)index\.html$/, '$1')

/** sitemap.xml: every page a search engine may list. */
export function renderSitemap(pages, dates) {
  const listed = pages.filter((page) => !refusesRobots(page.html)).sort(byRankThenDate(rankIn(SITEMAP_FIRST), dates))
  const lines = listed.map(({ file }) =>
    (dates.has(file) ? `  <url><loc>${addressOf(file)}</loc><lastmod>${dates.get(file)}</lastmod></url>` : `  <url><loc>${addressOf(file)}</loc></url>`))
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...lines, '</urlset>', ''].join('\n')
}

const asText = (page) => `# ${page.title}\nPage: ${addressOf(page.file)}\n\n${page.text}\n`

/**
 * The text versions: one file per page, bundles for the pages the prompt
 * cannot name one by one, and the button that names them.
 * Returns { files: [{ file, html }], button: { url, prompt }, named, bundled, length }.
 */
export function renderTexts(pages, dates) {
  const readable = pages.filter((page) => !NO_TEXT.has(page.file))
    .map((page) => ({ file: page.file, url: SITE_URL + page.file, title: titleOf(page.html, TITLE_SUFFIX), text: contentOf(page.html, 'main') }))
    .filter((page) => page.title)
    .sort(byRankThenDate(rankIn(TEXT_FIRST), dates))
  const address = (name) => `${SITE_URL}${TEXT_DIR}${name}${EXT}`
  const entryOf = {
    page: (page) => ({ title: page.title, url: address(slugOf(page.url, SITE_URL)) }),
    bundle: (group, index) => ({ title: `Weitere Seiten ${index + 1}`, url: address(`bundle-${index + 1}`), pages: group.length }),
  }
  const { named, bundled } = chooseShape(readable, { prose: PROSE, entryOf })
  const files = readable.map((page) => ({ file: `${TEXT_DIR}${slugOf(page.url, SITE_URL)}${EXT}`, html: asText(page) }))
  bundled.forEach((group, index) => {
    const header = `# ${SITE_URL} — Bündel ${index + 1} von ${bundled.length}\n\n> ${group.length} Seiten im Volltext.\n\n`
    files.push({ file: `${TEXT_DIR}bundle-${index + 1}${EXT}`, html: `${header}${group.map(asText).join('\n---\n\n')}\n` })
  })
  const entries = [...named.map(entryOf.page), ...bundled.map(entryOf.bundle)]
  return {
    files,
    button: { url: entries.length ? entries[0].url : SITE_URL, prompt: promptFrom(PROSE, entries) },
    named: named.length,
    bundled: bundled.map((group) => group.length),
    length: providerUrlLength(PROSE, entries),
  }
}

const asAttribute = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r?\n/g, '&#10;')

/** The home page with its button: the place between the two markers is a value of the build. */
export function renderButton(html, { url, prompt }) {
  const between = /( *<!-- talkitover:start -->\n)[\s\S]*?( *<!-- talkitover:end -->)/
  if (!between.test(html)) throw new Error('index.html: the marker <!-- talkitover:start --> is missing')
  // defer: loaded synchronously, the script blocks the parser in the middle of the hero.
  const markup = ['<script src="js/talkitover.js" defer></script>',
    `<talk-it-over url="${asAttribute(url)}" prompt="${asAttribute(prompt)}" data-prompt="site@1"></talk-it-over>`]
    .map((line) => `                        ${line}`).join('\n')
  return html.replace(between, (_, start, end) => `${start}${markup}\n${end}`)
}
