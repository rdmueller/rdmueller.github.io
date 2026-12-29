/**
 * The blog index pages/blog.html and the Atom feed pages/blog/feed.xml,
 * from the records of the posts. Pure functions of the content model.
 */
import { escapeHtml } from './html.mjs'
import { AUTHOR, MAIN_ID, SITE_URL, renderFooter, renderNavbar } from './frame.mjs'
import { SHARE_FALLBACK } from './share.mjs'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const TITLE = `Blog | ${AUTHOR}`
const INTRO = 'Gedanken zu AI, Software-Architektur, Dokumentation und der Zukunft der Softwareentwicklung.'
const READ = { de: 'Artikel lesen', en: 'Read the article' }

/** The posts of the blog, newest first. On one day the slug decides, so the order never depends on the file system. */
export function postsOfBlog(posts) {
  return posts.filter((post) => post.series === 'ralf')
    .sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug, 'en') : b.date.localeCompare(a.date)))
}

/** The small picture of a post in the index, if one was made; else the image itself. */
export function thumbOf(image, hasFile) {
  const thumb = image.replace(/\/linkedin\/([^/]+)\.(png|jpe?g)$/, '/linkedin/thumb/$1.jpg')
  return hasFile(thumb) ? thumb : image
}

function renderItem(post, hasFile) {
  const [year, month, day] = post.date.split('-')
  const href = `blog/${post.slug}.html`
  const tags = post.tags.map((tag) => `<span class="blog-tag">${escapeHtml(tag)}</span>`).join('')
  // The tags as JSON: a name may contain any character, and the filter compares whole names.
  return `
                <article class="blog-item" data-tags="${escapeHtml(JSON.stringify(post.tags))}" lang="${escapeHtml(post.lang)}">
                    <div class="blog-icon">
                        <img src="../${escapeHtml(thumbOf(post.image, hasFile))}" alt="" loading="lazy" width="240" height="160">
                    </div>
                    <div class="blog-date">
                        <span class="day">${day}</span>
                        <span class="month">${MONTHS_SHORT[Number(month) - 1]}</span>
                        <span class="year">${year}</span>
                    </div>
                    <div class="blog-content">
                        <div class="blog-meta">
                            <span class="lang-badge">${escapeHtml(post.lang.toUpperCase())}</span>${tags}
                        </div>
                        <h2><a href="${escapeHtml(href)}">${escapeHtml(post.title)}</a></h2>
                        <p>${escapeHtml(post.description)}</p>
                        <a class="blog-link" href="${escapeHtml(href)}">${READ[post.lang] ?? READ.en}</a>
                    </div>
                </article>
`
}

/**
 * @param posts       all records; the index shows the series "ralf"
 * @param navSnippet  scripts/nav-snippet.html
 * @param hasFile     (site-relative path) => boolean, to find thumbnails
 * @param year        the year of the copyright line
 */
export function renderBlogIndex({ posts, navSnippet, hasFile, year }) {
  const shown = postsOfBlog(posts)
  const tags = [...new Set(shown.flatMap((post) => post.tags))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const filters = ['                <button class="filter-btn active" data-filter="all">Alle</button>',
    ...tags.map((tag) => `                <button class="filter-btn" data-filter="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`)].join('\n')
  const description = 'Blog-Artikel über AI, Software-Architektur und Dokumentation'
  return `<!DOCTYPE html>
<html lang="de">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="Blog-Artikel von ${AUTHOR} über AI, Software-Architektur und Dokumentation">
    <link rel="canonical" href="${SITE_URL}pages/blog.html">
    <meta property="og:url" content="${SITE_URL}pages/blog.html">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${TITLE}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${SITE_URL}${SHARE_FALLBACK}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${TITLE}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${SITE_URL}${SHARE_FALLBACK}">
    <title>${TITLE}</title>
    <link rel="alternate" type="application/atom+xml" title="${TITLE}" href="blog/feed.xml">
    <link rel="icon" type="image/svg+xml" href="../favicon.svg">
    <link rel="stylesheet" href="../css/style.min.css">
    <script data-goatcounter="https://rdmueller.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>
<body>
${renderNavbar(navSnippet, '../', "Ralf's Corner")}

    <main id="${MAIN_ID}" class="page-content">
        <div class="container">
            <h1>Blog</h1>
            <p class="page-intro">
                ${INTRO}
                Ursprünglich auf LinkedIn veröffentlicht.
            </p>
            <p class="feed-link">
                <a href="blog/feed.xml"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="19" r="3"/><path d="M2 9v4a9 9 0 0 1 9 9h4A13 13 0 0 0 2 9z"/><path d="M2 2v4a16 16 0 0 1 16 16h4A20 20 0 0 0 2 2z"/></svg> RSS-Feed abonnieren</a>
            </p>

            <div class="blog-filters" id="blog-filters">
${filters}
            </div>

            <div class="blog-list" id="blog-list">
${shown.map((post) => renderItem(post, hasFile)).join('')}            </div>
        </div>
    </main>

${renderFooter('', year)}

    <script src="../js/main.js"></script>
    <script>
        // Tag filtering on static HTML: a post shows if it carries exactly the chosen tag.
        (function() {
            const filters = document.getElementById('blog-filters');
            const items = document.querySelectorAll('.blog-item');
            filters.addEventListener('click', function(e) {
                if (!e.target.classList.contains('filter-btn')) return;
                filters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                const filter = e.target.getAttribute('data-filter');
                items.forEach(item => {
                    const shown = filter === 'all' || JSON.parse(item.dataset.tags).includes(filter);
                    item.style.display = shown ? '' : 'none';
                });
            });
        })();
    </script>
</body>
</html>
`
}

const escapeXml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The Atom feed of the blog. Each entry names its language. */
export function renderFeed(posts) {
  const shown = postsOfBlog(posts)
  const feedUrl = `${SITE_URL}pages/blog/feed.xml`
  const entries = shown.map((post) => {
    const url = `${SITE_URL}pages/blog/${post.slug}.html`
    const content = `<p>${escapeHtml(post.description)}</p><p><a href="${escapeHtml(url)}">${READ[post.lang] ?? READ.en}</a></p>`
    return `    <entry xml:lang="${escapeXml(post.lang)}">
        <id>${escapeXml(url)}</id>
        <title>${escapeXml(post.title)}</title>
        <updated>${post.date}T00:00:00Z</updated>
        <link rel="alternate" href="${escapeXml(url)}" />
        <summary>${escapeXml(post.description)}</summary>
${post.tags.map((tag) => `        <category term="${escapeXml(tag)}" />`).join('\n')}
        <content type="html">${escapeXml(content)}</content>
    </entry>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="de">
    <title>${escapeXml(TITLE)}</title>
    <subtitle>${escapeXml(INTRO)}</subtitle>
    <link rel="self" href="${feedUrl}" />
    <link rel="alternate" href="${SITE_URL}pages/blog.html" />
    <id>${feedUrl}</id>
    <updated>${shown[0]?.date ?? '1970-01-01'}T00:00:00Z</updated>
    <author>
        <name>${escapeXml(AUTHOR)}</name>
        <uri>${SITE_URL}</uri>
    </author>
${entries.join('\n')}
</feed>
`
}
