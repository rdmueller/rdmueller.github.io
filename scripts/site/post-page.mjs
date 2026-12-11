/**
 * The page of a post: one layout for head, navigation, article and footer.
 *
 * A pure function of the content model. It reads no file and no clock.
 */
import { renderSection } from '../render-comments.mjs'
import { escapeHtml, germanDate, jsonForScript } from './html.mjs'

export const SITE_URL = 'https://rdmueller.github.io/'
const AUTHOR = 'Ralf D. Müller'
/** From pages/blog/<slug>.html to the site root. */
const ROOT = '../../'

/** The fields of a record this layout shows. */
const RENDERED = new Set(['slug', 'title', 'description', 'date', 'lang', 'tags', 'image', 'imageAlt', 'series'])

/** What differs between Ralf's Corner and Elfi's Corner. */
const SERIES = {
  ralf: { suffix: ` | ${AUTHOR}`, navLabel: "Ralf's Corner", back: { href: '../blog.html', text: 'Alle Artikel' } },
  elfi: { suffix: " | Elfi's Corner", navLabel: "Elfi's Corner", back: { href: '../elfi.html', text: "← Zurück zu Elfi's Corner" } },
}

/** The menu of the site for a page at `root`, the entry `activeLabel` marked. */
export function renderNav(snippet, root, activeLabel) {
  const list = snippet.slice(snippet.indexOf('<ul')).trim().replaceAll('{ROOT}', root)
  const marked = list.replace(`>${activeLabel}</a>`, ` class="active">${activeLabel}</a>`)
  if (activeLabel && marked === list) throw new Error(`the menu has no entry "${activeLabel}"`)
  return marked
}

function renderHead(post, series) {
  const address = `${SITE_URL}pages/blog/${post.slug}.html`
  const url = escapeHtml(address)
  const title = escapeHtml(post.title + series.suffix)
  const description = escapeHtml(post.description)
  const image = post.image ? `${SITE_URL}${post.image}` : null
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    ...(image && { image }),
    url: address,
    datePublished: post.date,
    inLanguage: post.lang,
    author: { '@type': 'Person', name: AUTHOR, url: SITE_URL },
  }
  const imageMeta = (property) => (image ? `\n    <meta ${property} content="${escapeHtml(image)}">` : '')
  return `<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${description}">
    <link rel="canonical" href="${url}">
    <meta property="og:url" content="${url}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">${imageMeta('property="og:image"')}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">${imageMeta('name="twitter:image"')}
    <title>${title}</title>
    <script type="application/ld+json">
${jsonForScript(jsonLd, '    ')}
    </script>
    <link rel="icon" type="image/svg+xml" href="${ROOT}favicon.svg">
    <link rel="stylesheet" href="${ROOT}css/style.min.css">
    <script data-goatcounter="https://rdmueller.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>`
}

function renderHero(post, hero) {
  if (!post.image) return ''
  const size = hero ? ` width="${hero.width}" height="${hero.height}"` : ''
  return `
            <figure class="article-hero">
                <img src="${ROOT}${escapeHtml(post.image)}"${size} alt="${escapeHtml(post.imageAlt ?? '')}">
            </figure>
`
}

/**
 * @param post        the record (content/schemas/post.schema.json)
 * @param body        the article as HTML, indented as it stands inside div.article-content
 * @param hero        { width, height } of the image, or null
 * @param comments    the comments of the post (content/schemas/comment.schema.json)
 * @param characters  id → character
 * @param navSnippet  scripts/nav-snippet.html
 * @param year        the year of the copyright line; the browser sets the current one
 */
export function renderPostPage({ post, body, hero = null, comments = [], characters = {}, navSnippet, year }) {
  const series = Object.hasOwn(SERIES, post.series) ? SERIES[post.series] : null
  if (!series) throw new Error(`no layout for the series "${post.series}"`)
  // A field the layout does not show yet must not vanish silently.
  const unrendered = Object.keys(post).filter((field) => !RENDERED.has(field))
  if (unrendered.length) throw new Error(`the layout does not render the field(s) ${unrendered.join(', ')} yet`)
  const commentsBlock = comments.length ? `${renderSection(comments, characters, '            ')}\n\n` : ''
  const tags = post.tags.map((tag) => `                    <span class="blog-tag">${escapeHtml(tag)}</span>`).join('\n')
  return `<!DOCTYPE html>
<html lang="${escapeHtml(post.lang)}">
${renderHead(post, series)}
<body>
    <nav class="navbar">
        <div class="container">
            <a href="${ROOT}index.html" class="logo">${AUTHOR}</a>
            ${renderNav(navSnippet, ROOT, series.navLabel)}
            <button class="mobile-menu-btn" aria-label="Menü öffnen">
                <span></span>
                <span></span>
                <span></span>
            </button>
        </div>
    </nav>

    <main class="article-page">
        <article class="container">
            <header class="article-header">
                <div class="article-meta">
                    <span class="lang-badge">${escapeHtml(post.lang.toUpperCase())}</span>
                    <time class="article-date" datetime="${escapeHtml(post.date)}">${germanDate(post.date)}</time>
                </div>
                <h1>${escapeHtml(post.title)}</h1>
            </header>
${renderHero(post, hero)}
            <div class="article-content">
${body.replace(/\s+$/, '')}
            </div>

${commentsBlock}            <footer class="article-footer">
                <div class="article-tags">
${tags}
                </div>
                <a href="${series.back.href}" class="back-link">${series.back.text}</a>
            </footer>
        </article>
    </main>

    <footer class="footer">
        <div class="container">
            <p>&copy; <span class="current-year">${year}</span> ${AUTHOR}. Alle Rechte vorbehalten.</p>
            <nav class="footer-nav">
                <a href="../impressum.html">Impressum</a>
                <a href="../datenschutz.html">Datenschutz</a>
            </nav>
        </div>
    </footer>

    <script src="${ROOT}js/main.js"></script>
</body>
</html>
`
}
