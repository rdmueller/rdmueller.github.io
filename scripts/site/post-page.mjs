/**
 * The page of a post: one layout for head, navigation, article and footer.
 *
 * A pure function of the content model. It reads no file and no clock.
 */
import { renderSection } from '../render-comments.mjs'
import { escapeHtml, longDate, jsonForScript } from './html.mjs'

export const SITE_URL = 'https://rdmueller.github.io/'
const AUTHOR = 'Ralf D. Müller'
/** Link previews of LinkedIn, Facebook and X show no SVG: a post with an SVG hero is shared with this picture. */
const SHARE_FALLBACK = 'images/ralf-mueller.jpg'
/** From pages/blog/<slug>.html to the site root. */
const ROOT = '../../'

/** The fields of a record this layout shows. */
const RENDERED = new Set([
  'slug', 'title', 'subtitle', 'description', 'date', 'lang', 'tags', 'series', 'linkedin',
  'image', 'imageAlt', 'imageCaption', 'imageLink', 'imageInArticle',
])

/** What differs between Ralf's Corner and Elfi's Corner. */
const SERIES = {
  ralf: { suffix: ` | ${AUTHOR}`, navLabel: "Ralf's Corner", back: { href: '../blog.html', de: '← Zurück zum Blog', en: '← Back to Blog' } },
  elfi: { suffix: " | Elfi's Corner", navLabel: "Elfi's Corner", back: { href: '../elfi.html', de: "← Zurück zu Elfi's Corner", en: "← Back to Elfi's Corner" } },
}

/** The menu of the site for a page at `root`, the entry `activeLabel` marked. */
export function renderNav(snippet, root, activeLabel) {
  const list = snippet.slice(snippet.indexOf('<ul')).trim().replaceAll('{ROOT}', root)
  const marked = list.replace(`>${activeLabel}</a>`, ` class="active">${activeLabel}</a>`)
  if (activeLabel && marked === list) throw new Error(`the menu has no entry "${activeLabel}"`)
  return marked
}

function renderHead(post, series, style) {
  if (/<\/style/i.test(style)) throw new Error('the style of the post must not contain "</style"')
  const local = style.trim() ? `\n    <style>\n${style.replace(/\s+$/, '')}\n    </style>` : ''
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
  const share = image && /\.svg$/i.test(post.image) ? `${SITE_URL}${SHARE_FALLBACK}` : image
  const imageMeta = (property) => (share ? `\n    <meta ${property} content="${escapeHtml(share)}">` : '')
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
    <link rel="stylesheet" href="${ROOT}css/style.min.css">${local}
    <script data-goatcounter="https://rdmueller.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>`
}

function renderHero(post, hero) {
  if (!post.image || post.imageInArticle === false) return ''
  const size = hero ? ` width="${hero.width}" height="${hero.height}"` : ''
  const img = `<img src="${ROOT}${escapeHtml(post.image)}"${size} alt="${escapeHtml(post.imageAlt ?? '')}">`
  const linked = post.imageLink ? `<a href="${escapeHtml(post.imageLink)}">${img}</a>` : img
  const caption = post.imageCaption ? `\n                <figcaption>${escapeHtml(post.imageCaption)}</figcaption>` : ''
  return `
            <figure class="article-hero">
                ${linked}${caption}
            </figure>
`
}

/** A text of the layout in the language of the post. A language without text is an error, not English. */
function textFor(texts, lang) {
  if (!Object.hasOwn(texts, lang)) throw new Error(`the layout has no text for the language "${lang}"`)
  return texts[lang]
}

const DISCUSS = { de: 'Auf LinkedIn diskutieren', en: 'Discuss on LinkedIn' }

function renderDiscuss(post) {
  if (!post.linkedin) return ''
  return `
                <div class="article-discuss">
                    <a href="${escapeHtml(post.linkedin)}" class="btn btn-primary" target="_blank" rel="noopener">
                        💬 ${textFor(DISCUSS, post.lang)}
                    </a>
                </div>`
}

/**
 * @param post        the record (content/schemas/post.schema.json)
 * @param body        the blocks of the article as HTML (div.article-content and what stands beside it), indented as on the page
 * @param style       CSS of this post alone, or ''
 * @param hero        { width, height } of the image, or null
 * @param comments    the comments of the post (content/schemas/comment.schema.json)
 * @param characters  id → character
 * @param navSnippet  scripts/nav-snippet.html
 * @param year        the year of the copyright line; the browser sets the current one
 */
export function renderPostPage({ post, body, style = '', hero = null, comments = [], characters = {}, navSnippet, year }) {
  const series = Object.hasOwn(SERIES, post.series) ? SERIES[post.series] : null
  if (!series) throw new Error(`no layout for the series "${post.series}"`)
  // A field the layout does not show yet must not vanish silently.
  const unrendered = Object.keys(post).filter((field) => !RENDERED.has(field))
  if (unrendered.length) throw new Error(`the layout does not render the field(s) ${unrendered.join(', ')} yet`)
  const commentsBlock = comments.length ? `${renderSection(comments, characters, '            ')}\n\n` : ''
  const tags = post.tags.map((tag) => `                    <span class="blog-tag">${escapeHtml(tag)}</span>`).join('\n')
  return `<!DOCTYPE html>
<html lang="${escapeHtml(post.lang)}">
${renderHead(post, series, style)}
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
                    <time class="article-date" datetime="${escapeHtml(post.date)}">${longDate(post.date, post.lang)}</time>
                </div>
                <h1>${escapeHtml(post.title)}</h1>${post.subtitle ? `\n                <p class="article-subtitle">${escapeHtml(post.subtitle)}</p>` : ''}
            </header>
${renderHero(post, hero)}
${body.replace(/\s+$/, '')}

${commentsBlock}            <footer class="article-footer">
                <div class="article-tags">
${tags}
                </div>${renderDiscuss(post)}
                <nav class="article-nav">
                    <a href="${series.back.href}" class="back-link">${textFor(series.back, post.lang)}</a>
                </nav>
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
