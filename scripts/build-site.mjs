#!/usr/bin/env node
/**
 * Builds the site into an output directory (story #250, ADR-003).
 *
 *   node scripts/build-site.mjs [--out _site]   validate → render → style sheet → image variants → copy
 *
 * Every post is generated from its record content/posts/<slug>.json and its
 * body content/posts/<slug>.html. From the pages follow the blog index, the feed,
 * sitemap.xml, the text versions in text/ and the button of the home page.
 * The style sheet css/style.min.css is joined from the parts in content/styles/site/.
 * A hand-written page gets menu bar and footer of the site. Every other file is copied as it is.
 *
 * The repository holds no generated page: the site exists in the output
 * directory only, and every check reads it there.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { listFiles, NOT_SERVED } from './site/files.mjs'
import { renderSheet } from './site/stylesheet.mjs'
import { withImages } from './site/images.mjs'
import { renderPostPage } from './site/post-page.mjs'
import { withHeadingAnchors } from './site/headings.mjs'
import { NAVBAR_PLACE, fillPlaces, langOf, rootFor, withFrame, withPageData, withStyles } from './site/frame.mjs'
import { renderConferenceCards, renderConferenceDetails, renderTalksList } from './site/talks.mjs'
import { renderBlogIndex, renderFeed } from './site/blog-index.mjs'
import { datesOf, renderButton, renderSitemap, renderTexts } from './site/derived.mjs'
import { format, validateRepo } from './validate-content.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** The build leaves this file in its output: only a directory that carries it is ever emptied. */
export const MARKER = '.built-by-build-site'

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf-8'))

/**
 * The posts: every record content/posts/<slug>.json with its body <slug>.html,
 * its own CSS <slug>.css if it has one, and its comments.
 * A record without body, and a body or CSS without record, is an error.
 */
export function loadPosts(repoDir) {
  const dir = path.join(repoDir, 'content/posts')
  const names = fs.readdirSync(dir).sort()
  const slugs = names.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
  const known = new Set(slugs)
  for (const name of names.filter((file) => /\.(html|css)$/.test(file))) {
    const slug = name.replace(/\.(html|css)$/, '')
    if (!known.has(slug)) throw new Error(`content/posts/${name}: no record content/posts/${slug}.json`)
  }
  return slugs.map((slug) => {
    const body = path.join(dir, `${slug}.html`)
    if (!fs.existsSync(body)) throw new Error(`content/posts/${slug}.json: no body content/posts/${slug}.html`)
    const style = path.join(dir, `${slug}.css`)
    const comments = path.join(repoDir, 'content/comments', `${slug}.json`)
    return {
      post: readJson(path.join(dir, `${slug}.json`)),
      body: fs.readFileSync(body, 'utf-8'),
      style: fs.existsSync(style) ? fs.readFileSync(style, 'utf-8') : '',
      comments: fs.existsSync(comments) ? readJson(comments) : [],
    }
  })
}

/** Width and height of a raster image; null for an SVG or a post without image. */
async function sizeOf(repoDir, image) {
  if (!image) return null
  const file = path.join(repoDir, image)
  if (!fs.existsSync(file)) throw new Error(`${image}: the image does not exist`)
  if (image.endsWith('.svg')) return null
  const { width, height } = await sharp(file).metadata()
  return { width, height }
}

/** The year of the newest post: the copyright line without asking the clock, so a build is repeatable. */
function newestYear(repoDir) {
  const dir = path.join(repoDir, 'content/posts')
  const years = fs.readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => Number(String(readJson(path.join(dir, name)).date).slice(0, 4)))
  const known = years.filter(Number.isInteger)
  if (!known.length) throw new Error('content/posts holds no record with a date')
  return Math.max(...known)
}

function assertValid(repoDir) {
  const { problems } = validateRepo(repoDir)
  if (problems.length) throw new Error(`Content is not valid:\n${problems.map((p) => `  ${format(p)}`).join('\n')}`)
}

/** The generated pages: [{ file, html }], site-relative. Validates first: the layout trusts the schema. */
export async function renderSite(repoDir, { year } = {}) {
  assertValid(repoDir)
  year ??= newestYear(repoDir)
  const characters = Object.fromEntries(readJson(path.join(repoDir, 'data/characters.json')).map((c) => [c.id, c]))
  const navSnippet = fs.readFileSync(path.join(repoDir, 'scripts/nav-snippet.html'), 'utf-8')
  const pages = []
  const posts = loadPosts(repoDir)
  for (const { post, body, style, comments } of posts) {
    const hero = await sizeOf(repoDir, post.image)
    try {
      pages.push({ file: `pages/blog/${post.slug}.html`, html: renderPostPage({ post, body, style, hero, comments, characters, navSnippet, year }) })
    } catch (error) {
      throw new Error(`content/posts/${post.slug}.json: ${error.message}`)
    }
  }
  const records = posts.map(({ post }) => post)
  const hasFile = (file) => fs.existsSync(path.join(repoDir, file))
  pages.push({ file: 'pages/blog.html', html: withPageData(renderBlogIndex({ posts: records, navSnippet, hasFile, year }), 'Blog') })
  pages.push({ file: 'pages/blog/feed.xml', html: renderFeed(records) })
  const talks = readJson(path.join(repoDir, 'data/talks.json'))
  const conferences = readJson(path.join(repoDir, 'data/conferences.json'))
  // What a hand-written page may ask for by name. Addresses inside are written for the page that asks.
  const places = (file) => ({
    talks: renderTalksList(talks, conferences, rootFor(file)),
    'talks-count': String(talks.length),
    conferences: renderConferenceCards(conferences, talks, rootFor(file)),
  })
  pages.push({ file: 'data/conference-details.json', html: renderConferenceDetails(conferences, talks, '') })
  const all = htmlPages(repoDir, pages, { navSnippet, year, places, styles: loadStyles(repoDir) })
  const framed = all.filter((page) => page.framed).map(({ file, html }) => ({ file, html }))
  // The home page appears once: with its menu and, from the derived stage, its button.
  const derived = renderDerived(all, records)
  const last = new Map([...pages, ...framed, ...derived].map((page) => [page.file, page]))
  return [...last.values()]
}

/** The rule sets hand-written pages share: content/styles/<name>.css, by name. */
export function loadStyles(repoDir) {
  const dir = path.join(repoDir, 'content/styles')
  if (!fs.existsSync(dir)) return {}
  const names = fs.readdirSync(dir).filter((name) => name.endsWith('.css')).sort()
  return Object.fromEntries(names.map((name) => [name.slice(0, -4), fs.readFileSync(path.join(dir, name), 'utf-8')]))
}

/**
 * Every HTML page of the site: the generated ones as generated, the hand-written
 * ones with the frame of the site (`framed`) in the places they mark.
 */
function htmlPages(repoDir, generated, frame) {
  const built = new Map(generated.map((page) => [page.file, page.html]))
  const files = new Set([...listFiles(repoDir), ...built.keys()])
  return [...files].filter((file) => file.endsWith('.html')).sort().map((file) => {
    if (built.has(file)) return { file, html: built.get(file), framed: false }
    const source = fs.readFileSync(path.join(repoDir, file), 'utf-8')
    try {
      const framed = NAVBAR_PLACE.test(source)
      const html = withFrame(withStyles(fillPlaces(source, frame.places(file)), frame.styles), { ...frame, file })
      return { file, html: framed ? withHeadingAnchors(withPageData(html), langOf(html)) : html, framed }
    } catch (error) {
      throw new Error(`${file}: ${error.message} (menu: scripts/nav-snippet.html, rules: scripts/site/frame.mjs)`)
    }
  })
}

/** What follows from the pages: sitemap, text versions, and the home page with its button. */
function renderDerived(pages, posts) {
  const dates = datesOf(pages, posts)
  const texts = renderTexts(pages, dates)
  const home = pages.find((page) => page.file === 'index.html')
  return [
    { file: 'sitemap.xml', html: renderSitemap(pages, dates) },
    ...texts.files,
    ...(home ? [{ file: 'index.html', html: renderButton(home.html, texts.button) }] : []),
  ]
}

/** Copies every file of the site that is not generated. Returns how many. */
export function copySite(repoDir, outDir, generated) {
  const skip = new Set(generated)
  const files = listFiles(repoDir).filter((file) => !skip.has(file) && !NOT_SERVED.has(file))
  for (const file of files) {
    const target = path.join(outDir, file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(path.join(repoDir, file), target)
  }
  return files.length
}

/**
 * The output directory, emptied. Refuses every directory the build did not
 * create itself: a wrong --out must never delete the repository or a source folder.
 */
export function prepareOutput(repoDir, outDir) {
  const repo = path.resolve(repoDir)
  const out = path.resolve(outDir)
  if (repo === out || repo.startsWith(out + path.sep)) throw new Error(`${out}: the output directory must not be or contain the repository`)
  if (fs.existsSync(out)) {
    if (!fs.statSync(out).isDirectory()) throw new Error(`${out}: is no directory`)
    if (fs.readdirSync(out).length && !fs.existsSync(path.join(out, MARKER))) {
      throw new Error(`${out}: is not empty and was not written by this build (no ${MARKER}) — refusing to delete it`)
    }
    fs.rmSync(out, { recursive: true })
  }
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, MARKER), '')
}

function writePages(outDir, pages) {
  for (const page of pages) {
    const target = path.join(outDir, page.file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, page.html)
  }
}

/**
 * The pages with their images as lighter variants (ADR-004), and the variants themselves.
 * Every HTML page takes part: the generated ones and the ones the build would copy.
 */
async function withVariants(repoDir, rendered) {
  const generated = new Set(rendered.map((page) => page.file))
  const copied = listFiles(repoDir).filter((file) => file.endsWith('.html') && !generated.has(file) && !NOT_SERVED.has(file))
    .map((file) => ({ file, html: fs.readFileSync(path.join(repoDir, file), 'utf-8') }))
  const html = [...rendered.filter((page) => page.file.endsWith('.html')), ...copied]
  const { pages, variants } = await withImages(repoDir, html)
  const last = new Map([...rendered, ...pages, ...variants].map((page) => [page.file, page]))
  return [...last.values()]
}

/** validate → render → style sheet → variants of the images → copy. Throws with every problem named, before anything is written. */
export async function build(repoDir, outDir, options) {
  const rendered = await renderSite(repoDir, options)
  const sheet = renderSheet(repoDir)
  const pages = [...await withVariants(repoDir, rendered), sheet]
  prepareOutput(repoDir, outDir)
  const copied = copySite(repoDir, outDir, pages.map((page) => page.file))
  writePages(outDir, pages)
  return { generated: pages.length, copied }
}

/** { out } — or an error for anything else. */
export function parseArgs(argv) {
  const args = [...argv]
  let out = '_site'
  while (args.length) {
    const arg = args.shift()
    if (arg === '--out' && args.length && !args[0].startsWith('--')) out = args.shift()
    else throw new Error(`Unknown or incomplete argument "${arg}". Usage: build-site.mjs [--out <dir>]`)
  }
  return { out }
}

export async function main(argv, repoDir = ROOT) {
  const { out } = parseArgs(argv)
  const started = performance.now()
  const { generated, copied } = await build(repoDir, path.resolve(repoDir, out))
  console.log(`Site built in ${out}: ${generated} page(s) generated, ${copied} file(s) copied, ${Math.round(performance.now() - started)} ms.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
