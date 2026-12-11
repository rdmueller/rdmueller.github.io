/**
 * Renders the comments of each post into its page (story #256).
 *
 * Source: content/comments/<slug>.json and data/characters.json.
 * Target: the block <section class="comments-section"> … </section> in
 * pages/blog/<slug>.html, right above the article footer.
 * A post without a comments file carries no block.
 *
 * The comments are part of the page: a reader sees them without JavaScript,
 * and the browser asks no other host for them.
 *
 *   node scripts/render-comments.mjs           writes the pages
 *   node scripts/render-comments.mjs --check   changes nothing, fails if a page is stale
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COMMENTS_DIR = 'content/comments'
const PAGES_DIR = 'pages/blog'
/** From pages/blog/<slug>.html to the site root. */
const TO_ROOT = '../../'

const SECTION = /[ \t]*<section class="comments-section"[\s\S]*?<\/section>\n*/
const count = (text, pattern) => (text.match(pattern) ?? []).length
const FOOTER = /^([ \t]*)<footer class="article-footer">/m

const escape = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A blank line in the text starts a new paragraph. */
const paragraphs = (text, indent) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  .map((part) => `${indent}<p>${escape(part).replace(/\n/g, '<br>')}</p>`).join('\n')

function renderComment(comment, characters, indent, isReply) {
  const character = Object.hasOwn(characters, comment.author) ? characters[comment.author] : null
  if (!character) throw new Error(`unknown character "${comment.author}"`)
  const role = comment.role ?? character.role
  const likes = (comment.likes ?? []).length
    ? `\n${indent}        <div class="comment-likes">${escape(comment.likes.join(', '))} liked this</div>`
    : ''
  return `${indent}<div class="comment${isReply ? ' comment-reply' : ''}">
${indent}    <div class="comment-avatar"><img src="${TO_ROOT}${escape(character.avatar)}" alt="" width="40" height="40" loading="lazy"></div>
${indent}    <div class="comment-body">
${indent}        <div class="comment-header"><strong class="comment-author">${escape(character.name)}</strong> <span class="comment-role">${escape(role)}</span></div>
${paragraphs(comment.text, `${indent}        `)}${likes}
${indent}    </div>
${indent}</div>`
}

/** The block of one post; empty when the post has no comments. */
export function renderSection(comments, characters, indent = '') {
  if (!comments?.length) return ''
  const inner = `${indent}        `
  const items = comments.flatMap((comment) => [
    renderComment(comment, characters, inner, false),
    ...(comment.replies ?? []).map((reply) => renderComment(reply, characters, inner, true)),
  ])
  return `${indent}<section class="comments-section" id="linkedwild-comments">
${indent}    <h2>LinkedWild</h2>
${indent}    <div class="comments-list" id="character-comments">
${items.join('\n')}
${indent}    </div>
${indent}</section>`
}

/** The page with its comments block replaced, added or removed. Everything else stays as it is. */
export function applyComments(html, comments, characters) {
  // The script owns exactly one block of a known shape. Anything else is a page to repair by hand.
  if (count(html, /class="comments-section"/g) > 1) throw new Error('more than one comments block')
  if (count(html, /class="article-footer"/g) > 1) throw new Error('more than one article footer')
  const block = html.match(SECTION)
  if (block && count(block[0], /<section\b/g) > 1) throw new Error('a <section> inside the comments block')
  const without = html.replace(SECTION, '')
  if (without.includes('class="comments-section"')) throw new Error('a comments block the script cannot read')
  if (!comments?.length) return without
  const footer = without.match(FOOTER)
  if (!footer) throw new Error('no <footer class="article-footer"> to put the comments above')
  const section = renderSection(comments, characters, footer[1])
  return without.slice(0, footer.index) + section + '\n\n' + without.slice(footer.index)
}

/** All pages as they should be: [{ file, current, wanted }]. Throws on a comments file without a page. */
export function plan(repoDir = ROOT) {
  const read = (file) => fs.readFileSync(path.join(repoDir, file), 'utf-8')
  const characters = Object.fromEntries(JSON.parse(read('data/characters.json')).map((c) => [c.id, c]))
  const commentsDir = path.join(repoDir, COMMENTS_DIR)
  const withComments = new Set(fs.existsSync(commentsDir)
    ? fs.readdirSync(commentsDir).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
    : [])
  const pages = fs.readdirSync(path.join(repoDir, PAGES_DIR))
    .filter((name) => name.endsWith('.html') && name !== 'index.html').sort()
  const slugs = new Set(pages.map((name) => name.slice(0, -5)))
  for (const slug of withComments) {
    if (!slugs.has(slug)) throw new Error(`${COMMENTS_DIR}/${slug}.json: no page ${PAGES_DIR}/${slug}.html`)
  }
  return pages.map((name) => {
    const slug = name.slice(0, -5)
    const file = `${PAGES_DIR}/${name}`
    const current = read(file)
    const comments = withComments.has(slug) ? JSON.parse(read(`${COMMENTS_DIR}/${slug}.json`)) : []
    try {
      return { file, current, wanted: applyComments(current, comments, characters) }
    } catch (error) {
      throw new Error(`${file}: ${error.message}`)
    }
  })
}

function main() {
  const check = process.argv.includes('--check')
  let pages
  try {
    pages = plan()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
  const stale = pages.filter((page) => page.current !== page.wanted)
  if (check) {
    for (const page of stale) console.error(`${page.file}: comments differ from ${COMMENTS_DIR}`)
    if (stale.length) {
      console.error(`${stale.length} page(s) stale. Run: node scripts/render-comments.mjs`)
      process.exit(1)
    }
    console.log(`Comments are current on ${pages.length} pages.`)
    return
  }
  for (const page of stale) fs.writeFileSync(path.join(ROOT, page.file), page.wanted)
  console.log(`Comments rendered: ${stale.length} of ${pages.length} pages changed.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
