#!/usr/bin/env node
/**
 * Builds the site into an output directory (story #250, ADR-003).
 *
 *   node scripts/build-site.mjs [--out _site]   validate → render → copy
 *   node scripts/build-site.mjs --check         fails if a generated page in the repository is stale
 *   node scripts/build-site.mjs --sync          writes the generated pages into the repository
 *
 * Every post is generated from its record content/posts/<slug>.json and its
 * body content/posts/<slug>.html. From the pages follow the blog index, the feed,
 * sitemap.xml, the text versions in text/ and the button of the home page.
 * A hand-written page gets the menu of the site. Every other file is copied as it is.
 *
 * The folder text/ belongs to the build: a file there that the build does not
 * generate is never copied, reported by --check and removed by --sync.
 *
 * --check and --sync exist for the transition: the checks still run on the
 * repository, so a generated file is committed and has to match the build.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { listFiles, NOT_SERVED } from './site/files.mjs'
import { renderPostPage } from './site/post-page.mjs'
import { NAV, withNav } from './site/frame.mjs'
import { renderBlogIndex, renderFeed } from './site/blog-index.mjs'
import { TEXT_DIR, datesOf, renderButton, renderSitemap, renderTexts } from './site/derived.mjs'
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
  pages.push({ file: 'pages/blog.html', html: renderBlogIndex({ posts: records, navSnippet, hasFile, year }) })
  pages.push({ file: 'pages/blog/feed.xml', html: renderFeed(records) })
  const all = htmlPages(repoDir, pages, navSnippet)
  const framed = all.filter((page) => page.framed).map(({ file, html }) => ({ file, html }))
  // The home page appears once: with its menu and, from the derived stage, its button.
  const derived = renderDerived(all, records)
  const last = new Map([...pages, ...framed, ...derived].map((page) => [page.file, page]))
  return [...last.values()]
}

/**
 * Every HTML page of the site: the generated ones as generated, the hand-written
 * ones with the menu of the site (`framed`) in place of the one they carry.
 */
function htmlPages(repoDir, generated, navSnippet) {
  const built = new Map(generated.map((page) => [page.file, page.html]))
  const files = new Set([...listFiles(repoDir).filter((file) => !file.startsWith(TEXT_DIR)), ...built.keys()])
  return [...files].filter((file) => file.endsWith('.html')).sort().map((file) => {
    if (built.has(file)) return { file, html: built.get(file), framed: false }
    const source = fs.readFileSync(path.join(repoDir, file), 'utf-8')
    try {
      return { file, html: withNav(source, navSnippet, file), framed: NAV.test(source) }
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
  // A file in a directory the build owns is either generated or left over.
  const files = listFiles(repoDir).filter((file) => !skip.has(file) && !NOT_SERVED.has(file) && !file.startsWith(TEXT_DIR))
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

/** validate → render → copy. Throws with every problem named, before anything is written. */
export async function build(repoDir, outDir, options) {
  const pages = await renderSite(repoDir, options)
  prepareOutput(repoDir, outDir)
  const copied = copySite(repoDir, outDir, pages.map((page) => page.file))
  writePages(outDir, pages)
  return { generated: pages.length, copied }
}

/** Generated pages whose committed copy differs from the build. */
export async function stalePages(repoDir, options) {
  return staleAmong(repoDir, await renderSite(repoDir, options))
}

function staleAmong(repoDir, pages) {
  const committed = (file) => (fs.existsSync(path.join(repoDir, file)) ? fs.readFileSync(path.join(repoDir, file), 'utf-8') : null)
  return pages.filter((page) => committed(page.file) !== page.html)
}

/** Files in a directory the build owns that the build no longer generates. */
export function leftovers(repoDir, pages) {
  const generated = new Set(pages.map((page) => page.file))
  return listFiles(repoDir).filter((file) => file.startsWith(TEXT_DIR) && !generated.has(file))
}

/** { mode: 'build' | 'check' | 'sync', out } — or an error for anything else. */
export function parseArgs(argv) {
  const args = [...argv]
  let mode = 'build'
  let out = '_site'
  while (args.length) {
    const arg = args.shift()
    if (arg === '--check' || arg === '--sync') mode = arg.slice(2)
    else if (arg === '--out' && args.length && !args[0].startsWith('--')) out = args.shift()
    else throw new Error(`Unknown or incomplete argument "${arg}". Usage: build-site.mjs [--out <dir>] | --check | --sync`)
  }
  return { mode, out }
}

async function check(repoDir) {
  const pages = await renderSite(repoDir)
  const stale = staleAmong(repoDir, pages)
  const left = leftovers(repoDir, pages)
  for (const page of stale) console.error(`${page.file}: differs from what the build generates`)
  for (const file of left) console.error(`${file}: the build no longer generates this file`)
  if (stale.length + left.length) throw new Error(`${stale.length} generated page(s) stale, ${left.length} left over. Run: node scripts/build-site.mjs --sync`)
  console.log('Generated pages in the repository are current.')
}

async function sync(repoDir) {
  const pages = await renderSite(repoDir)
  const stale = staleAmong(repoDir, pages)
  // Remove first: where the file system ignores case, a left-over may share its name with a file to write.
  const left = leftovers(repoDir, pages)
  for (const file of left) fs.rmSync(path.join(repoDir, file))
  writePages(repoDir, stale)
  console.log(`${stale.length} generated page(s) written into the repository, ${left.length} left over removed.`)
}

export async function main(argv, repoDir = ROOT) {
  const { mode, out } = parseArgs(argv)
  if (mode === 'check') return check(repoDir)
  if (mode === 'sync') return sync(repoDir)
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
