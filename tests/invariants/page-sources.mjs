/**
 * What a page of a post says about the post, place by place.
 * Invariant INV-10 compares these values with the record of the post.
 */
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

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// Tags are a set: the order in which a source lists them is no contradiction.
export const comparable = (field, value) => (field === 'tags' ? [...value].sort() : value)
