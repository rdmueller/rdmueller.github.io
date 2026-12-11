import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DECISIONS, extract, isoDate, looksGerman, reconcile, report, sourcesOfIndex, sourcesOfPage } from '../../scripts/extract-post-metadata.mjs'
import { loadValidator } from '../../scripts/validate-content.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const NO_RULES = { rules: {}, decisions: {} }

const sources = (over = {}) => ({
  title: { h1: 'Ein Arcade-Automat aus einem Satz', 'og:title': 'Ein Arcade-Automat aus einem Satz' },
  description: { 'meta description': 'Kurz.', 'blog.json': 'Der Teaser der Übersicht.' },
  tags: { article: ['KI', 'Agentic Coding'], 'blog.json': ['GenAI', 'Agentic Coding'] },
  image: { 'og:image': 'images/ralf-mueller.jpg', hero: 'images/blog/a.png', 'blog.json': 'images/blog/a.png' },
  ...over,
})

test('#247: the date of an article is read in both languages', () => {
  assert.equal(isoDate('11. Dezember 2026'), '2026-12-11')
  assert.equal(isoDate('6 August 2026'), '2026-08-06')
  assert.equal(isoDate('December 11, 2026'), '2026-12-11')
  assert.equal(isoDate('irgendwann'), 'irgendwann')
})

test('#247: without a rule, a conflict is reported with every value and no value is written', () => {
  const result = reconcile('uwe-arcade', sources(), NO_RULES)
  const tags = result.conflicts.find((conflict) => conflict.field === 'tags')
  assert.deepEqual(tags.values, [['article', ['KI', 'Agentic Coding']], ['blog.json', ['GenAI', 'Agentic Coding']]])
  assert.equal('tags' in result.record, false)
  assert.equal(result.record.title, 'Ein Arcade-Automat aus einem Satz')
  const text = report([result])
  assert.match(text, /### uwe-arcade/)
  assert.match(text, /\| tags \| article \| KI, Agentic Coding \|\n\| tags \| blog\.json \| GenAI, Agentic Coding \|/)
})

test('#247: the author\'s rules decide — teaser, vocabulary of the index, picture of the article', () => {
  const { record, conflicts, overridden } = reconcile('uwe-arcade', sources())
  assert.deepEqual(conflicts, [])
  assert.equal(record.description, 'Der Teaser der Übersicht.')
  assert.deepEqual(record.tags, ['GenAI', 'Agentic Coding'])
  assert.equal(record.image, 'images/blog/a.png')
  assert.deepEqual(overridden.map((item) => [item.field, item.by, item.values.map(([source]) => source)]), [
    ['description', 'blog.json', ['meta description']],
    ['tags', 'blog.json', ['article']],
    ['image', 'hero', ['og:image']],
  ])
})

test('#247: the heading is the title', () => {
  const { record } = reconcile('a', sources({ title: { h1: 'Long: with subtitle', '<title>': 'Long', 'blog.json': 'Long: with subtitle' } }))
  assert.equal(record.title, 'Long: with subtitle')
})

test('#247: a post outside the index keeps its meta description; Elfi keeps her own tags', () => {
  const { record } = reconcile('elfi-a', sources({ description: { 'meta description': 'Kurz.', 'og:description': 'Anders.' } }))
  assert.equal(record.description, 'Kurz.')
  assert.deepEqual(record.tags, ['KI', 'Agentic Coding'])
  assert.equal(record.series, 'elfi')
})

test('#247: what the report says a rule overrode', () => {
  const text = report([reconcile('uwe-arcade', sources())])
  assert.match(text, /in 1 a rule decided between sources/)
  assert.match(text, /\| tags \| \*\*blog\.json\*\* \(record\) \| GenAI, Agentic Coding \|\n\| tags \| article \| KI, Agentic Coding \|/)
  assert.match(text, /## Open conflicts\n\nNone\./)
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
  assert.deepEqual(sourcesOfIndex({ title: 'T', excerpt: 'E', tags: [] }).tags, { 'blog.json': undefined })
})

test('#247: every post of the repository yields a valid record, and no conflict is left open', () => {
  const validate = loadValidator()('post')
  const results = extract(REPO)
  assert.ok(results.length >= 101)
  for (const { record, conflicts, missing } of results) {
    assert.deepEqual(conflicts, [], record.slug)
    assert.deepEqual(missing, [], record.slug)
    assert.ok(validate(record), `${record.slug}: ${JSON.stringify(validate.errors)}`)
  }
  for (const slug of Object.keys(DECISIONS)) assert.ok(results.some(({ record }) => record.slug === slug), `${slug} is no post`)
})

test('#247: a decision speaks even where the sources agree, and where none speaks', () => {
  const decisions = { a: { date: '2026-03-19', imageAlt: 'Alt' } }
  const { record, missing, overridden } = reconcile('a', { date: { 'JSON-LD': '2026-03-18', 'article date': '2026-03-18' }, imageAlt: { hero: undefined } }, { decisions })
  assert.equal(record.date, '2026-03-19')
  assert.equal(record.imageAlt, 'Alt')
  assert.deepEqual(missing, [])
  assert.deepEqual(overridden.map((item) => [item.field, item.by]), [['date', 'decision'], ['imageAlt', 'decision']])
})

test('#247: where the sources agree but for the order, the preferred source gives the order', () => {
  const { record, overridden } = reconcile('a', { tags: { article: ['A', 'B'], 'blog.json': ['B', 'A'] } })
  assert.deepEqual(record.tags, ['B', 'A'])
  assert.deepEqual(overridden, [])
})

test('#247: only the picture at the head of the article is its picture; both title suffixes go', () => {
  const page = sourcesOfPage('elfi-a', `<html><head><title>T | Elfi's Corner</title></head><body>
    <div class="article-content"><div class="video-facade"><img src="../../images/videos/x.jpg" alt="Play video"></div></div></body></html>`)
  assert.equal(page.image.hero, undefined)
  assert.equal(page.imageAlt.hero, undefined)
  assert.equal(page.title['<title>'], 'T')
})

test('#247: the report names English posts with a German description', () => {
  assert.equal(looksGerman('Prompting ist offener Regelkreis. Bessere Tests schlagen bessere Prompts und die Praxis.'), true)
  assert.equal(looksGerman('What a weekend on main looked like when the bottleneck stopped being typing.'), false)
  const result = reconcile('a', { lang: { '<html lang>': 'en' }, description: { 'blog.json': 'Das ist der Teaser und er ist nicht englisch.' } })
  assert.match(report([result]), /## To check: English post, German description\n[^#]*\| a \| Das ist der Teaser/)
})

test('#247: the records of the repository are what the extraction yields, one per article', () => {
  const dir = path.join(REPO, 'content/posts')
  const results = extract(REPO)
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort(), results.map(({ record }) => `${record.slug}.json`).sort())
  for (const { record } of results) assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, `${record.slug}.json`), 'utf-8')), record, record.slug)
})
