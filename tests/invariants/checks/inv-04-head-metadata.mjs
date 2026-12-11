import { resolveLocal } from '../../lib/site.mjs'

const SITE_URL = 'https://rdmueller.github.io/'
const FEED = 'pages/blog/feed.xml'

const isNoindex = ($) => /noindex/i.test($('meta[name="robots" i]').attr('content') ?? '')

/** A page of Ralf's Corner: its index and its posts. They offer the feed; Elfi's Corner is not in it. */
const isBlogPage = (path) => path === 'pages/blog.html' || /^pages\/blog\/(?!elfi-)[^/]+\.html$/.test(path)

function jsonLdProblem($) {
  const blocks = $('script[type="application/ld+json"]').map((_, el) => $(el).text()).get()
  if (!blocks.length) return 'no JSON-LD'
  for (const block of blocks) {
    try {
      JSON.parse(block)
    } catch {
      return 'JSON-LD that does not parse'
    }
  }
  return null
}

function imageProblem(page, site) {
  const image = page.$('meta[property="og:image"]').attr('content')?.trim()
  if (!image) return 'no og:image'
  if (!image.startsWith(SITE_URL)) return `an og:image that is not an absolute address of the site (${image})`
  return site.has(decodeURI(image.slice(SITE_URL.length))) ? null : `an og:image that does not exist (${image})`
}

/**
 * INV-04: what a search engine and a link preview read from a page is complete:
 * canonical address, description, og:image that exists, JSON-LD that parses,
 * exactly one <h1>; pages of the blog offer the feed.
 */
export default {
  id: 'INV-04',
  title: 'every indexable page carries complete metadata',
  hint: 'add what is named to the <head> of the page; a post gets it all from its record (scripts/site/post-page.mjs). A page that search engines shall not list says so: <meta name="robots" content="noindex">.',
  // A redirect stub shows nothing, and a page marked noindex is not read for listing.
  appliesTo: (page) => !page.isRedirect && !isNoindex(page.$),
  check(page, site) {
    const { $ } = page
    const canonical = $('link[rel="canonical"]').attr('href')?.trim()
    const headings = $('h1').length
    const feed = $('link[rel="alternate"][type="application/atom+xml"]').attr('href')
    const problems = [
      !canonical ? 'no canonical address' : !canonical.startsWith(SITE_URL) ? `a canonical address that is not an absolute address of the site (${canonical})` : null,
      $('meta[name="description"]').attr('content')?.trim() ? null : 'no description',
      imageProblem(page, site),
      jsonLdProblem($),
      headings === 1 ? null : headings === 0 ? 'no <h1>' : `${headings} <h1> instead of one`,
      !isBlogPage(page.path) || resolveLocal(page.path, feed) === FEED ? null : 'no link to the feed (<link rel="alternate" type="application/atom+xml">)',
    ].filter(Boolean)
    return problems.length ? problems.join('; ') : null
  },
}
