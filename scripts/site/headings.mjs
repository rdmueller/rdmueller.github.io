/**
 * Headings of an article can be linked to: every h2 and h3 inside
 * .article-content gets an id and a permalink, at build time. A reader
 * without JavaScript can follow a link to a section, too. The sign of the
 * permalink (§) comes from the style sheet: it is no text of the article.
 */
import { escapeHtml } from './html.mjs'

const CONTENT = /class="(?:[^"]*\s)?article-content(?:\s[^"]*)?"/
const HEADING = /<(h[23])\b([^>]*)>([\s\S]*?)<\/\1>/g
const ID = /\sid="([^"]*)"/
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const LABEL = { de: (title) => `Link zum Abschnitt „${title}“`, en: (title) => `Link to the section "${title}"` }

/** The text a reader sees: without tags, entities as characters. */
function textOf(html) {
  return html.replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (_, name) => NAMED[name] ?? ' ')
    .replace(/\s+/g, ' ').trim()
}

/** "Über Größe & Maß" → "uber-grosse-mass". */
export function slugOf(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/**
 * @param html  a page, or the body of a post
 * @param lang  the language of the page: the label of the permalink speaks it
 * @returns the same HTML; h2 and h3 from .article-content to the end of the article carry id and permalink
 */
export function withHeadingAnchors(html, lang = 'de') {
  const start = html.search(CONTENT)
  if (start === -1) return html
  if (!Object.hasOwn(LABEL, lang)) throw new Error(`no permalink label for the language "${lang}"`)
  const close = html.indexOf('</article>', start)
  const end = close === -1 ? html.length : close
  const used = new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((found) => found[1]))
  const article = html.slice(start, end).replace(HEADING, (whole, tag, attributes, inner) => {
    if (inner.includes('class="heading-anchor"')) return whole
    const title = textOf(inner)
    let id = attributes.match(ID)?.[1]
    if (!id) {
      const base = slugOf(title) || 'section'
      id = base
      for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`
      used.add(id)
      attributes = ` id="${id}"${attributes}`
    }
    return `<${tag}${attributes}>${inner}<a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="${escapeHtml(LABEL[lang](title))}"></a></${tag}>`
  })
  return html.slice(0, start) + article + html.slice(end)
}
