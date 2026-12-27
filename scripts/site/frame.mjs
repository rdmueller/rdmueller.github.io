/**
 * What every page of the site shares: the menu and the footer.
 */
import * as cheerio from 'cheerio'
import { jsonForScript } from './html.mjs'

export const SITE_URL = 'https://rdmueller.github.io/'
export const AUTHOR = 'Ralf D. Müller'

/** The menu as a page or the menu file carries it. */
export const NAV = /<ul class="nav-links">[\s\S]*?<\/ul>/

const ENTRY = /<a\s+([^>]*?)\s+data-en="([^"]*)"([^>]*)>([^<]*)<\/a>/g

/**
 * The menu of the site for a page at `root`, the entry `activeLabel` (its German label) marked,
 * the labels in the language of the page.
 */
export function renderNav(snippet, root, activeLabel, lang = 'de') {
  const found = NAV.exec(snippet)
  if (!found) throw new Error('the menu file holds no <ul class="nav-links">')
  const list = found[0].replaceAll('{ROOT}', root)
  const marked = list.replace(`>${activeLabel}</a>`, ` class="active">${activeLabel}</a>`)
  if (activeLabel && marked === list) throw new Error(`the menu has no entry "${activeLabel}"`)
  textFor(lang)
  if ((marked.match(/<a\b/g) ?? []).length !== (marked.match(ENTRY) ?? []).length) {
    throw new Error('every entry of the menu names its English label after its address: <a href="…" data-en="…">')
  }
  return marked.replace(ENTRY, (_, before, english, after, german) => `<a ${before}${after}>${lang === 'en' ? english : german}</a>`)
}

/** Which entry of the menu a page marks as its own. The first rule that fits decides. */
const ACTIVE = [
  [/^pages\/manifesto(\.de)?\.html$/, 'Manifest'],
  [/^pages\/blog\.html$/, "Ralf's Corner"],
  [/^pages\/blog\/elfi-.*\.html$/, "Elfi's Corner"],
  [/^pages\/blog\/.*\.html$/, "Ralf's Corner"],
  [/^pages\/elfi\.html$/, "Elfi's Corner"],
  [/^pages\/profiles\/.*\.html$/, "Elfi's Corner"],
  [/^pages\/talks\.html$/, 'Vorträge'],
  [/^pages\/vortragsangebot\.html$/, 'Vorträge'],
  [/^pages\/talks\/.*\.html$/, 'Vorträge'],
  [/^dark-factory\/.*\.html$/, 'Vorträge'],
]
export const activeLabelFor = (file) => ACTIVE.find(([pattern]) => pattern.test(file))?.[1]

// GitHub Pages serves 404.html for any missing address, at any depth: only addresses from the root work there.
const FROM_ROOT = new Set(['404.html'])
/** From a page to the root of the site: "" at the root, "../" in pages/, "/" where the depth is unknown. */
export const rootFor = (file) => (FROM_ROOT.has(file) ? '/' : '../'.repeat(file.split('/').length - 1))

const TEXT = {
  de: { skip: 'Zum Inhalt springen', menu: 'Menü öffnen', close: 'Menü schließen', rights: 'Alle Rechte vorbehalten.', legal: '' },
  // The legal pages are German and keep their German names: marked, so a screen reader pronounces them right.
  en: { skip: 'Skip to content', menu: 'Open menu', close: 'Close menu', rights: 'All rights reserved.', legal: ' lang="de"' },
}
/**
 * What the frame says in one language and not in the other: the labels of the
 * menu and the texts of menu bar and footer. For the check of the language (INV-05).
 */
export function frameWords(snippet) {
  const entries = [...(NAV.exec(snippet)?.[0] ?? '').matchAll(ENTRY)]
  const said = {
    de: [...entries.map((entry) => entry[4]), TEXT.de.skip, TEXT.de.menu, TEXT.de.rights.replace(/\.$/, ''), 'Impressum', 'Datenschutz'],
    en: [...entries.map((entry) => entry[2]), TEXT.en.skip, TEXT.en.menu, TEXT.en.rights.replace(/\.$/, '')],
  }
  return { de: said.de.filter((word) => !said.en.includes(word)), en: said.en.filter((word) => !said.de.includes(word)) }
}

function textFor(lang) {
  if (!Object.hasOwn(TEXT, lang)) throw new Error(`the frame has no texts for the language "${lang}"`)
  return TEXT[lang]
}

/** The id of <main>: where the skip link of the menu bar leads. */
export const MAIN_ID = 'main'

/**
 * The menu bar, and before it the link that skips it: the first stop of a keyboard.
 * @param root from the page to the site root, e.g. "../../"
 */
export function renderNavbar(navSnippet, root, activeLabel, lang = 'de') {
  return `    <a class="skip-link" href="#${MAIN_ID}">${textFor(lang).skip}</a>
    <nav class="navbar">
        <div class="container">
            <a href="${root}index.html" class="logo">${AUTHOR}</a>
            ${renderNav(navSnippet, root, activeLabel, lang)}
            <button class="mobile-menu-btn" aria-label="${textFor(lang).menu}" data-close-label="${textFor(lang).close}">
                <span></span>
                <span></span>
                <span></span>
            </button>
        </div>
    </nav>`
}

/**
 * @param pages  from the page to the folder pages/, e.g. "../" or ""
 * @param credit HTML of the page's own after the rights, e.g. who took the photo
 */
export function renderFooter(pages, year, lang = 'de', credit = '') {
  return `    <footer class="footer">
        <div class="container">
            <p>&copy; <span class="current-year">${year}</span> ${AUTHOR}. ${textFor(lang).rights}${credit ? ` ${credit}` : ''}</p>
            <nav class="footer-nav">
                <a href="${pages}impressum.html"${textFor(lang).legal}>Impressum</a>
                <a href="${pages}datenschutz.html"${textFor(lang).legal}>Datenschutz</a>
                <a href="${pages}blog/feed.xml">RSS</a>
            </nav>
        </div>
    </footer>`
}

/** From a page to the folder pages/: "" inside it, "../" one level down, "pages/" at the root. */
export function pagesFor(file) {
  if (FROM_ROOT.has(file)) return '/pages/'
  const dirs = file.split('/').slice(0, -1)
  if (dirs[0] === 'pages') return '../'.repeat(dirs.length - 1)
  return `${'../'.repeat(dirs.length)}pages/`
}

/**
 * A page with a description of itself for search engines (JSON-LD), made from
 * what its <head> says already: address, title, description, language. A page
 * that describes itself, that names no canonical address or that asks not to
 * be listed stays as it is.
 * @param type the schema.org type of the page
 */
export function withPageData(html, type = 'WebPage') {
  const $ = cheerio.load(html)
  const url = $('link[rel="canonical"]').attr('href')
  if (!url || $('script[type="application/ld+json"]').length || /noindex/i.test($('meta[name="robots" i]').attr('content') ?? '')) return html
  const data = {
    '@context': 'https://schema.org',
    '@type': type,
    url,
    name: $('title').text().trim(),
    description: $('meta[name="description"]').attr('content')?.trim(),
    inLanguage: $('html').attr('lang'),
    isPartOf: { '@type': 'WebSite', url: SITE_URL, name: AUTHOR },
  }
  const block = `    <script type="application/ld+json">\n${jsonForScript(data, '    ')}\n    </script>\n`
  const end = html.search(/^[ \t]*<\/head>/m)
  if (end === -1) throw new Error('the page has no </head> on a line of its own')
  return html.slice(0, end) + block + html.slice(end)
}

const ANY_PLACE = /<!--\s*site:/
export const NAVBAR_PLACE = /^[ \t]*<!-- site:navbar -->$/m
export const FOOTER_PLACE = /^[ \t]*<!-- site:footer(?: (.*?))? -->$/m

/**
 * A hand-written page with the values of the build in the places it marks:
 * <!-- site:<name> -->. A place alone on its line is replaced with its line,
 * a place inside a line with the value only. A name the build does not know
 * stays, and withFrame reports it.
 */
export function fillPlaces(html, places) {
  let filled = html
  for (const [name, value] of Object.entries(places)) {
    if (html.split(`<!-- site:${name} -->`).length > 2) throw new Error(`the place <!-- site:${name} --> is marked twice`)
    filled = filled.replace(new RegExp(`^[ \\t]*<!-- site:${name} -->$`, 'gm'), () => value).replaceAll(`<!-- site:${name} -->`, () => value)
  }
  return filled
}

export const STYLE_PLACE = /^[ \t]*<!-- site:style ([a-z0-9-]+(?: [a-z0-9-]+)*) -->$/m

/**
 * A hand-written page with the styles it asks for by name, in the place it
 * marks with <!-- site:style <name> [<name> …] -->. A rule set lives once,
 * in content/styles/<name>.css, however many pages use it.
 */
export function withStyles(html, styles) {
  const styled = html.replace(STYLE_PLACE, (_, names) => {
    const sets = names.split(' ').map((name, at, all) => {
      if (all.indexOf(name) !== at) throw new Error(`the page asks for the styles "${name}" twice`)
      if (!Object.hasOwn(styles, name)) throw new Error(`the page asks for the styles "${name}", but there is no content/styles/${name}.css`)
      return styles[name].replace(/\s+$/, '')
    })
    return `    <style>\n${sets.join('\n')}\n    </style>`
  })
  // A second place, or one the pattern does not read, would reach the reader as a comment.
  const left = /<!--\s*site:style[^>]*>/.exec(styled)
  if (left) throw new Error(`a page marks one place for styles, alone on its line, with names in small letters: ${left[0]}`)
  return styled
}

/** The <main> of a framed page gets the id the skip link leads to. */
function withMainId(html) {
  const mains = [...html.matchAll(/<main(?=[\s>])([^>]*)>/gi)]
  if (mains.length !== 1) throw new Error(`a page with the menu bar has one <main>, this one has ${mains.length}: the skip link leads there`)
  const [whole, attributes] = mains[0]
  if (/\sid\s*=/i.test(attributes)) throw new Error(`<main> carries no id of its own: the build names it "${MAIN_ID}"`)
  return html.replace(whole, () => `<main id="${MAIN_ID}"${attributes}>`)
}

/** The language a page names in <html lang>. */
export function langOf(html) {
  const lang = /<html[^>]*\slang="([^"]*)"/.exec(html)?.[1]
  if (!lang) throw new Error('the page names no language (<html lang>)')
  return lang
}

/**
 * A hand-written page with the frame of the site: menu bar and footer in the
 * places it marks with <!-- site:navbar --> and <!-- site:footer -->. The
 * language of the page decides the language of the frame. A page without
 * these places stays as it is.
 */
export function withFrame(html, { navSnippet, file, year }) {
  if (!ANY_PLACE.test(html)) return html
  if (!NAVBAR_PLACE.test(html) || !FOOTER_PLACE.test(html)) {
    throw new Error('a page marks both places, <!-- site:navbar --> and <!-- site:footer -->, each alone on its line')
  }
  const lang = langOf(html)
  const framed = withMainId(html)
    .replace(NAVBAR_PLACE, () => renderNavbar(navSnippet, rootFor(file), activeLabelFor(file), lang))
    .replace(FOOTER_PLACE, (_, credit) => renderFooter(pagesFor(file), year, lang, credit))
  // A second place, or one the pattern does not read, would reach the reader as a comment.
  if (ANY_PLACE.test(framed)) throw new Error(`a place is marked twice, misspelled or unknown: ${/<!--\s*site:[^>]*>/.exec(framed)[0]}`)
  return framed
}
