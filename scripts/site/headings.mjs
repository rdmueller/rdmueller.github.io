/**
 * Headings of an article can be linked to: every h2 and h3 inside
 * .article-content gets an id and a permalink, at build time. A reader
 * without JavaScript can follow a link to a section, too. The sign of the
 * permalink (§) comes from the style sheet: it is no text of the article.
 *
 * The headings are found by pattern, not by parsing: a heading inside a
 * comment, <pre> or <script> would count as one. No article has such a heading.
 */
import { MAIN_ID } from './frame.mjs'

const CONTENT = /class="(?:[^"]*\s)?article-content(?:\s[^"]*)?"/
const HEADING = /<(h[23])\b([^>]*)>([\s\S]*?)<\/\1>/g
const ID = /\sid="([^"]*)"/
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  ndash: '–', mdash: '—', hellip: '…', rarr: '→', larr: '←', times: '×', shy: '',
}
const LABEL = { de: 'Link zu diesem Abschnitt', en: 'Link to this section' }
/** Ids the frame of a page and the scripts use: no heading may take one. */
const RESERVED = [MAIN_ID, 'linkedwild-comments', 'character-comments', 'primary-navigation', 'video-lightbox', 'video-iframe', 'conf-lightbox-title', 'tabs-nav']

/** The text a reader sees: without tags, entities as characters. */
function textOf(html) {
  return html.replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (whole, name) => {
      // A guess would give the section another address than the reader's browser once did.
      if (!Object.hasOwn(NAMED, name)) throw new Error(`a heading uses the entity ${whole}, which the build does not know: write the character itself`)
      return NAMED[name]
    })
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
  const used = new Set([...RESERVED, ...[...html.matchAll(/\sid="([^"]*)"/g)].map((found) => found[1])])
  const article = html.slice(start, end).replace(HEADING, (whole, tag, attributes, inner) => {
    if (inner.includes('class="heading-anchor"')) return whole
    let id = attributes.match(ID)?.[1]
    if (id === '') throw new Error('a heading has an empty id: remove it, or name the section')
    if (!id) {
      const base = slugOf(textOf(inner)) || 'section'
      id = base
      for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`
      used.add(id)
      attributes = ` id="${id}"${attributes}`
    }
    return `<${tag}${attributes}>${inner}<a class="heading-anchor" href="#${id}" aria-label="${LABEL[lang]}"></a></${tag}>`
  })
  return html.slice(0, start) + article + html.slice(end)
}
