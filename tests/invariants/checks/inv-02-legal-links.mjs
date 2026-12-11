import { resolveLocal } from '../../lib/site.mjs'

const REQUIRED = [
  ['pages/impressum.html', 'Impressum'],
  ['pages/datenschutz.html', 'Datenschutz'],
]

/** INV-02: every page links to Impressum and Datenschutz. */
export default {
  id: 'INV-02',
  title: 'every page links to Impressum and Datenschutz',
  hint: 'mark the place <!-- site:footer --> in the page: the build puts the footer there (scripts/site/frame.mjs) — it links to impressum.html and datenschutz.html.',
  // A redirect stub shows nothing; the page it leads to carries the links.
  appliesTo: (page) => !page.isRedirect,
  check(page) {
    const targets = new Set(
      page.$('a[href]').map((_, a) => resolveLocal(page.path, page.$(a).attr('href'))).get()
    )
    const missing = REQUIRED.filter(([target]) => !targets.has(target)).map(([, name]) => name)
    return missing.length ? `no link to ${missing.join(' and ')}` : null
  },
}
