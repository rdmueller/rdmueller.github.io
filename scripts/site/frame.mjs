/**
 * What every page of the site shares: the menu and the footer.
 */
export const SITE_URL = 'https://rdmueller.github.io/'
export const AUTHOR = 'Ralf D. Müller'

/** The menu as a page or the menu file carries it. */
export const NAV = /<ul class="nav-links">[\s\S]*?<\/ul>/

/** The menu of the site for a page at `root`, the entry `activeLabel` marked. */
export function renderNav(snippet, root, activeLabel) {
  const found = NAV.exec(snippet)
  if (!found) throw new Error('the menu file holds no <ul class="nav-links">')
  const list = found[0].replaceAll('{ROOT}', root)
  const marked = list.replace(`>${activeLabel}</a>`, ` class="active">${activeLabel}</a>`)
  if (activeLabel && marked === list) throw new Error(`the menu has no entry "${activeLabel}"`)
  return marked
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

/** A hand-written page with the menu of the site in place of the one it carries. A page without menu stays as it is. */
export function withNav(html, snippet, file) {
  if (!NAV.test(html)) return html
  const nav = renderNav(snippet, rootFor(file), activeLabelFor(file))
  return html.replace(NAV, () => nav)
}

/** @param root from the page to the site root, e.g. "../../" */
export function renderNavbar(navSnippet, root, activeLabel) {
  return `    <nav class="navbar">
        <div class="container">
            <a href="${root}index.html" class="logo">${AUTHOR}</a>
            ${renderNav(navSnippet, root, activeLabel)}
            <button class="mobile-menu-btn" aria-label="Menü öffnen">
                <span></span>
                <span></span>
                <span></span>
            </button>
        </div>
    </nav>`
}

/** @param pages from the page to the folder pages/, e.g. "../" or "" */
export function renderFooter(pages, year) {
  return `    <footer class="footer">
        <div class="container">
            <p>&copy; <span class="current-year">${year}</span> ${AUTHOR}. Alle Rechte vorbehalten.</p>
            <nav class="footer-nav">
                <a href="${pages}impressum.html">Impressum</a>
                <a href="${pages}datenschutz.html">Datenschutz</a>
            </nav>
        </div>
    </footer>`
}
