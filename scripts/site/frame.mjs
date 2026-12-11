/**
 * What every page of the site shares: the menu and the footer.
 */
export const SITE_URL = 'https://rdmueller.github.io/'
export const AUTHOR = 'Ralf D. Müller'

/** The menu of the site for a page at `root`, the entry `activeLabel` marked. */
export function renderNav(snippet, root, activeLabel) {
  const list = snippet.slice(snippet.indexOf('<ul')).trim().replaceAll('{ROOT}', root)
  const marked = list.replace(`>${activeLabel}</a>`, ` class="active">${activeLabel}</a>`)
  if (activeLabel && marked === list) throw new Error(`the menu has no entry "${activeLabel}"`)
  return marked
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
