#!/usr/bin/env node
/**
 * One-time migration: collects the metadata of every post from the places
 * that hold it today, and writes one record per post. (Story #247)
 *
 *   node scripts/extract-post-metadata.mjs [repoDir]
 *
 * Where the sources agree, the value goes into content/posts/<slug>.json.
 * Where they disagree, the author's rule decides (RULES, DECISIONS below).
 * Where no rule speaks, nothing is written for that field: the conflict goes
 * into content/posts/CONFLICTS.md, and the author decides. The script does
 * not guess. The report also lists what each rule overrode.
 *
 * This is the one script that may read finished pages (ADR-001): it exists
 * to end that practice, and goes once the records are the source.
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as cheerio from 'cheerio'

const SITE = 'https://rdmueller.github.io/'
const SUFFIX = / \| (?:Ralf D\. Müller|Elfi's Corner)$/
const MONTHS = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12,
  january: 1, february: 2, march: 3, may: 5, june: 6, july: 7, october: 10, december: 12 }

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim() || undefined
const local = (address) => (address?.startsWith(SITE) ? address.slice(SITE.length) : address)

/** "11. Dezember 2026" or "December 11, 2026" → "2026-12-11"; anything else stays as written. */
export function isoDate(text) {
  const value = clean(text)
  if (!value) return undefined
  // "11. Dezember 2026", "6 August 2026", "December 11, 2026"
  const dayFirst = /^(\d{1,2})\.?\s*([A-Za-zä]+)\s+(\d{4})$/.exec(value)
  const monthFirst = /^([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})$/.exec(value)
  const [day, month, year] = dayFirst ? [dayFirst[1], dayFirst[2], dayFirst[3]] : monthFirst ? [monthFirst[2], monthFirst[1], monthFirst[3]] : []
  const number = MONTHS[month?.toLowerCase()]
  return number ? `${year}-${String(number).padStart(2, '0')}-${String(day).padStart(2, '0')}` : value
}

/** Every value a page states for each field, by the place that states it. */
export function sourcesOfPage(slug, html) {
  return sourcesOfDocument(slug, cheerio.load(html))
}

export function sourcesOfDocument(slug, $) {
  const meta = (selector) => clean($(selector).attr('content'))
  let ld = {}
  try {
    ld = JSON.parse($('script[type="application/ld+json"]').first().text() || '{}')
  } catch {
    ld = { broken: true }
  }
  // Only the picture at the head of the article. A picture further down illustrates a paragraph.
  const hero = $('.article-hero img').first()
  const heroSrc = hero.attr('src') ? new URL(hero.attr('src'), `${SITE}pages/blog/${slug}.html`).href : undefined
  const tags = $('.article-tags .blog-tag').map((_, el) => clean($(el).text())).get()
  return {
    title: { 'h1': clean($('h1').first().text()), '<title>': clean($('title').text())?.replace(SUFFIX, ''),
      'og:title': meta('meta[property="og:title"]')?.replace(SUFFIX, ''), 'twitter:title': meta('meta[name="twitter:title"]')?.replace(SUFFIX, ''),
      'JSON-LD': clean(ld.headline) },
    description: { 'meta description': meta('meta[name="description"]'), 'og:description': meta('meta[property="og:description"]'),
      'twitter:description': meta('meta[name="twitter:description"]'), 'JSON-LD': clean(ld.description) },
    date: { 'JSON-LD': clean(ld.datePublished)?.slice(0, 10), 'article date': isoDate($('.article-date').first().text()) },
    lang: { '<html lang>': clean($('html').attr('lang')), 'JSON-LD': clean(ld.inLanguage) },
    tags: { 'article': tags.length ? tags : undefined },
    image: { 'og:image': local(meta('meta[property="og:image"]')), 'twitter:image': local(meta('meta[name="twitter:image"]')),
      'JSON-LD': local(clean(typeof ld.image === 'string' ? ld.image : ld.image?.url)), 'hero': local(heroSrc) },
    imageAlt: { 'hero': clean(hero.attr('alt')) },
  }
}

/** The values data/blog.json states for a post. */
export function sourcesOfIndex(entry) {
  if (!entry) return {}
  return { title: { 'blog.json': clean(entry.title) }, description: { 'blog.json': clean(entry.excerpt) }, date: { 'blog.json': clean(entry.date) },
    lang: { 'blog.json': clean(entry.lang) }, tags: { 'blog.json': entry.tags?.length ? entry.tags : undefined },
    image: { 'blog.json': clean(entry.icon) }, linkedin: { 'blog.json': clean(entry.linkedin) } }
}

/**
 * The author's decisions (issue #247): which source is right when they disagree.
 * The first source of the list that states a value wins.
 */
export const RULES = {
  // The heading of the article is the title; <title> and Open Graph often carry a short form.
  title: () => ['h1'],
  // The teaser of the blog index; a post that is not in the index keeps its meta description.
  description: () => ['blog.json', 'meta description'],
  // The vocabulary of the blog index. Elfi's posts are not in it and keep their own tags until #248.
  tags: (series) => (series === 'elfi' ? ['article'] : ['blog.json', 'article']),
  // The picture the article shows. og:image names the author's portrait on many posts: a defect of the page.
  image: () => ['hero', 'blog.json'],
}

/** Single cases no rule covers. */
export const DECISIONS = {
  // JSON-LD, index and feed say the 19th; only the line under the heading says the 18th.
  'closed-loop-coding': { date: '2026-03-19' },
  // These two show a video where other posts show a picture: no page describes the picture of the index.
  'solid-semantic-anchor': { imageAlt: 'Still from the video: the Open-Closed Principle as a diagram — a closed module with a padlock, and beside it the same module extended by a plugin.' },
  'semantic-anchors-video': { imageAlt: 'Still from the video: Ralf stands in a vast library and watches Elfi the Ragdoll cat, who sits on a pile of books and reaches for a glowing book on the shelf.' },
}

const seriesOf = (slug) => (slug.startsWith('elfi-') ? 'elfi' : 'ralf')

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// Tags are a set: the order in which a source lists them is no contradiction.
export const comparable = (field, value) => (field === 'tags' ? [...value].sort() : value)

/**
 * @returns {{record: object, conflicts: {field, values: [source, value][]}[], missing: string[],
 *            overridden: {field, by: string, value, values: [source, value][]}[]}}
 */
export function reconcile(slug, sources, { rules = RULES, decisions = DECISIONS, required = ['title', 'description', 'date', 'lang', 'tags', 'image', 'imageAlt'] } = {}) {
  const series = seriesOf(slug)
  const record = { slug }
  const conflicts = []
  const missing = []
  const overridden = []
  for (const [field, bySource] of Object.entries(sources)) {
    const stated = Object.entries(bySource).filter(([, value]) => value !== undefined)
    const decided = decisions[slug]?.[field]
    if (!stated.length && decided === undefined) {
      if (required.includes(field)) missing.push(field)
      continue
    }
    const differs = (value, [, other]) => !same(comparable(field, other), comparable(field, value))
    const preferred = (rules[field]?.(series) ?? []).find((name) => bySource[name] !== undefined)
    // A decision speaks first, then the rule. Where all sources agree, the rule only picks whose spelling is kept.
    const winner = decided !== undefined ? ['decision', decided] : stated.find(([source]) => source === preferred)
    if (!winner && !stated.some((entry) => differs(stated[0][1], entry))) {
      record[field] = stated[0][1]
      continue
    }
    if (!winner) {
      conflicts.push({ field, values: stated })
      continue
    }
    record[field] = winner[1]
    const others = stated.filter((entry) => differs(winner[1], entry))
    if (others.length || winner[0] === 'decision') overridden.push({ field, by: winner[0], value: winner[1], values: others })
  }
  record.series = series
  return { record, conflicts, missing, overridden }
}

const merge = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((field) => [field, { ...a[field], ...b[field] }]))
const cell = (value) => (Array.isArray(value) ? value.join(', ') : String(value)).replace(/\|/g, '\\|')

// A crude sign, good enough for a list the author reads: words German uses all the time and English never.
const GERMAN = /(?<![\w-])(?:der|die|das|und|ist|nicht|ein|eine|für|mit|wie|warum|wird|sind|auf|aus|hat|zu|von|dem|ich|wir|sich|bei|oder|auch|wenn|statt|kein|keine|über|einen|einem)(?![\w-])/gi
export const looksGerman = (text) => (text.match(GERMAN) ?? []).length >= 2

const count = (results, key) => {
  const perField = {}
  for (const r of results) for (const item of r[key]) perField[item.field] = (perField[item.field] ?? 0) + 1
  return Object.entries(perField).sort((x, y) => y[1] - x[1])
}

// Sources that say the same are listed together.
function grouped(field, values) {
  const groups = []
  for (const [source, value] of values) {
    const group = groups.find((g) => same(comparable(field, g.value), comparable(field, value)))
    if (group) group.sources.push(source)
    else groups.push({ value, sources: [source] })
  }
  return groups
}

export function report(results) {
  const withConflicts = results.filter((r) => r.conflicts.length)
  const withMissing = results.filter((r) => r.missing.length)
  const withOverridden = results.filter((r) => r.overridden.length)
  const lines = ['# Post metadata: where the sources disagree', '',
    'Written by `scripts/extract-post-metadata.mjs`. Do not edit: decide, change the rules in the script, run it again.', '',
    `${results.length} posts. ${withConflicts.length} have a conflict no rule decides, ${withMissing.length} lack a required field, ` +
      `in ${withOverridden.length} a rule decided between sources.`, '']
  if (withMissing.length) {
    lines.push('## Missing', '', '| Post | Fields no source states |', '|---|---|',
      ...withMissing.map((r) => `| ${r.record.slug} | ${r.missing.join(', ')} |`), '')
  }
  lines.push('## Open conflicts', '')
  if (!withConflicts.length) lines.push('None.', '')
  for (const r of withConflicts) {
    lines.push(`### ${r.record.slug}`, '', '| Field | Source | Value |', '|---|---|---|')
    for (const conflict of r.conflicts) {
      for (const group of grouped(conflict.field, conflict.values)) lines.push(`| ${conflict.field} | ${group.sources.join(', ')} | ${cell(group.value)} |`)
    }
    lines.push('')
  }
  const foreign = results.filter((r) => r.record.lang === 'en' && looksGerman(r.record.description ?? ''))
  lines.push('## To check: English post, German description', '',
    'The page says the same today, so no rule is broken. The description goes into search results and link previews.', '')
  if (!foreign.length) lines.push('None.', '')
  else lines.push('| Post | Description |', '|---|---|', ...foreign.map((r) => `| ${r.record.slug} | ${cell(r.record.description)} |`), '')
  lines.push('## Decided by rule', '',
    'The record holds the value of the winning source. The other sources still say something else on the page:',
    'that is what the pipeline repairs when it writes the pages from the records.', '',
    '| Field | Posts |', '|---|---|', ...count(results, 'overridden').map(([field, posts]) => `| ${field} | ${posts} |`), '')
  for (const r of withOverridden) {
    lines.push(`### ${r.record.slug}`, '', '| Field | Source | Value |', '|---|---|---|')
    for (const item of r.overridden) {
      lines.push(`| ${item.field} | **${item.by}** (record) | ${cell(item.value)} |`)
      for (const group of grouped(item.field, item.values)) lines.push(`| ${item.field} | ${group.sources.join(', ')} | ${cell(group.value)} |`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

export function extract(repoDir) {
  const blogDir = path.join(repoDir, 'pages', 'blog')
  const index = JSON.parse(fs.readFileSync(path.join(repoDir, 'data', 'blog.json'), 'utf-8'))
  const bySlug = new Map(index.filter((entry) => /^blog\/[^/]+\.html$/.test(entry.url ?? '')).map((entry) => [entry.url.slice(5, -5), entry]))
  const results = []
  for (const file of fs.readdirSync(blogDir).filter((name) => name.endsWith('.html')).sort()) {
    const html = fs.readFileSync(path.join(blogDir, file), 'utf-8')
    if (/http-equiv=["']refresh/i.test(html)) continue // a redirect stub is no post
    const slug = file.slice(0, -5)
    results.push(reconcile(slug, merge(sourcesOfPage(slug, html), sourcesOfIndex(bySlug.get(slug)))))
  }
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repoDir = path.resolve(process.argv[2] ?? '.')
  const outDir = path.join(repoDir, 'content', 'posts')
  fs.mkdirSync(outDir, { recursive: true })
  const results = extract(repoDir)
  for (const { record } of results) fs.writeFileSync(path.join(outDir, `${record.slug}.json`), JSON.stringify(record, null, 2) + '\n', 'utf-8')
  fs.writeFileSync(path.join(outDir, 'CONFLICTS.md'), report(results) + '\n', 'utf-8')
  const sum = (key) => results.reduce((total, r) => total + r[key].length, 0)
  console.log(`${results.length} records written to content/posts. ${sum('conflicts')} open conflict(s), ${sum('overridden')} decided by rule, see content/posts/CONFLICTS.md.`)
}
