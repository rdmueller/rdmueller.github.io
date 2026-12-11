/**
 * What a page says, reduced to what a migration must not lose. (Story #238)
 *
 * A record is a set of lines per category. Markup, class names and whitespace
 * are left out on purpose: they may change, the content may not.
 */
import { parsePage, resolveLocal } from '../lib/site.mjs'

export const CATEGORIES = ['mainText', 'frameText', 'links', 'images', 'meta']

const BLOCKS =
  'address,article,aside,blockquote,br,dd,details,div,dl,dt,fieldset,figcaption,figure,footer,form,' +
  'h1,h2,h3,h4,h5,h6,header,hr,li,main,nav,ol,p,pre,section,summary,table,td,th,tr,ul'

/** Marks a block boundary. A newline will not do: source text wraps. */
const BREAK = '\u0001'

/** The visible text below `root`, one line per block. */
function linesOf($, root) {
  const copy = root.clone()
  copy.find('script,style,noscript,template').remove()
  copy.find(BLOCKS).each((_, el) => {
    $(el).before(BREAK).after(BREAK)
  })
  return copy
    .text()
    .split(BREAK)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** A reference as a reader would follow it: site-relative, or the full URL. */
function target(pagePath, reference) {
  if (!reference) return null
  if (reference.startsWith('#')) return `${pagePath}${reference}`
  const local = resolveLocal(pagePath, reference)
  if (local === null) return reference.trim()
  const fragment = reference.includes('#') ? reference.slice(reference.indexOf('#')) : ''
  return local + fragment
}

function metaOf($) {
  const lines = []
  const add = (key, value) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') lines.push(`${key}=${String(value).trim()}`)
  }
  add('lang', $('html').attr('lang'))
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

function flatten(value, prefix = '') {
  if (value === null || typeof value !== 'object') return [[prefix, value]]
  return Object.entries(value).flatMap(([key, inner]) => flatten(inner, prefix ? `${prefix}.${key}` : String(key)))
}

/**
 * @returns {{mainText: string[], frameText: string[], links: string[], images: string[], meta: string[]}}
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
    meta: metaOf($),
  }
}
