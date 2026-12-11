/**
 * What a page says, reduced to what a migration must not lose. (Story #238)
 *
 * A record is a list of lines per category. Markup, class names, the order of
 * lines and whitespace between tags are left out on purpose: they may change,
 * the content may not. Structure is not compared either: a heading that
 * became a paragraph keeps its text and passes.
 */
import { parsePage, resolveLocal } from '../lib/site.mjs'

export const CATEGORIES = ['mainText', 'frameText', 'links', 'images', 'labels', 'assets', 'meta']

/** Elements that end a line of text. Buttons too: a row of them is a list. */
const BLOCKS =
  'address,article,aside,blockquote,br,button,dd,details,div,dl,dt,fieldset,figcaption,figure,footer,form,' +
  'h1,h2,h3,h4,h5,h6,header,hr,li,main,nav,ol,option,p,section,summary,table,td,th,tr,ul'

/** Marks a block boundary. A newline will not do: source text wraps. */
const BREAK = '\u0001'

/** Prefix of a line whose whitespace counts: a line of a code block. */
export const VERBATIM = 'pre| '

/** The visible text below `root`, one line per block. */
function linesOf($, root) {
  const copy = root.clone()
  copy.find('script,style,noscript,template').remove()
  // In a code block the line breaks and the indentation are the content.
  copy.find('pre').each((_, el) => {
    const lines = $(el).text().replace(/\r/g, '').split('\n').map((line) => line.trimEnd()).filter(Boolean)
    $(el).replaceWith(BREAK + lines.map((line) => VERBATIM + line).join(BREAK) + BREAK)
  })
  copy.find(BLOCKS).each((_, el) => {
    $(el).before(BREAK).after(BREAK)
  })
  return copy
    .text()
    .split(BREAK)
    .map((line) => (line.startsWith(VERBATIM) ? line : line.replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
}

/** A reference as a reader would follow it: site-relative, or the full URL. */
function target(pagePath, reference) {
  if (!reference) return null
  if (reference.startsWith('#')) return `${pagePath}${reference}`
  const local = resolveLocal(pagePath, reference)
  if (local === null) return reference.trim()
  const rest = reference.match(/[?#].*$/)
  return local + (rest ? rest[0] : '')
}

function metaOf($) {
  const lines = []
  const add = (key, value) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') lines.push(`${key}=${String(value).trim()}`)
  }
  add('lang', $('html').attr('lang'))
  add('charset', $('meta[charset]').attr('charset'))
  add('title', $('head > title').text())
  add('canonical', $('link[rel="canonical"]').attr('href'))
  $('link[rel="alternate"]').each((_, el) => {
    add(`alternate[${$(el).attr('hreflang') || $(el).attr('type') || ''}]`, $(el).attr('href'))
  })
  $('meta[name], meta[property], meta[http-equiv]').each((_, el) => {
    const key = $(el).attr('name') || $(el).attr('property') || $(el).attr('http-equiv')
    if (key.toLowerCase() !== 'viewport') add(key, $(el).attr('content'))
  })
  $('script[type="application/ld+json"]').each((_, el) => {
    for (const [key, value] of flatten(parseJson($(el).text()))) add(`jsonld.${key}`, value)
  })
  return lines
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return { invalid: text.replace(/\s+/g, ' ').trim() }
  }
}

/** Arrays lose their index: reordering a list of keywords is not a loss. */
function flatten(value, prefix = '') {
  if (value === null || typeof value !== 'object') return [[prefix, value]]
  if (Array.isArray(value)) return value.flatMap((inner) => flatten(inner, `${prefix}[]`))
  return Object.entries(value).flatMap(([key, inner]) => flatten(inner, prefix ? `${prefix}.${key}` : key))
}

/** What the page loads and embeds: scripts, stylesheets, frames, custom elements. */
function assetsOf($, pagePath) {
  const lines = []
  $('script[src]').each((_, el) => lines.push(`script=${target(pagePath, $(el).attr('src'))}`))
  $('link[rel="stylesheet"][href]').each((_, el) => lines.push(`stylesheet=${target(pagePath, $(el).attr('href'))}`))
  $('iframe[src], video[src], audio[src], source[src], embed[src], object[data]').each((_, el) => {
    lines.push(`${el.tagName}=${target(pagePath, $(el).attr('src') || $(el).attr('data'))}`)
  })
  $('body *').each((_, el) => {
    if (el.tagName.includes('-')) lines.push(`element=${el.tagName}${$(el).attr('url') ? ` url=${$(el).attr('url')}` : ''}`)
  })
  return lines
}

/** Text that lives in attributes only: what a screen reader or a tooltip says. */
function labelsOf($) {
  const lines = []
  $('body [aria-label], body [title], body [placeholder]').each((_, el) => {
    for (const name of ['aria-label', 'title', 'placeholder']) {
      const value = ($(el).attr(name) || '').replace(/\s+/g, ' ').trim()
      if (value) lines.push(`${name}=${value}`)
    }
  })
  return lines
}

/**
 * @returns {Record<string, string[]>} lines per category, see CATEGORIES
 */
export function recordOf(pagePath, html) {
  const { $ } = parsePage(pagePath, html)
  const main = $('main').first()
  const hasMain = main.length > 0

  const body = $('body').clone()
  if (hasMain) body.find('main').first().remove()

  return {
    mainText: linesOf($, hasMain ? main : $('body')),
    frameText: hasMain ? linesOf($, body) : [],
    links: $('a[href]').map((_, a) => target(pagePath, $(a).attr('href'))).get().filter(Boolean),
    images: $('img[src]')
      .map((_, img) => `${target(pagePath, $(img).attr('src'))} | alt=${($(img).attr('alt') || '').trim()}`)
      .get(),
    labels: labelsOf($),
    assets: assetsOf($, pagePath),
    meta: metaOf($),
  }
}

/** The addresses a feed or sitemap lists. Regenerating it must not drop one. */
export function entriesOf(xml) {
  const found = [...xml.matchAll(/<(loc|id)>\s*([^<\s]+)\s*<\/\1>/g)].map((m) => m[2])
  return [...new Set(found)]
}
