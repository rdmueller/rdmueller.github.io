#!/usr/bin/env node
/**
 * Builds the site into an output directory (story #250, ADR-003).
 *
 *   node scripts/build-site.mjs [--out _site]   validate → render → copy
 *   node scripts/build-site.mjs --check         fails if a generated page in the repository is stale
 *   node scripts/build-site.mjs --sync          writes the generated pages into the repository
 *
 * A post with a body file content/posts/<slug>.html is generated from its
 * record and that body. Every other file of the site is copied as it is.
 *
 * --check and --sync exist for the transition: GitHub Pages still serves the
 * branch, so a generated page is committed and has to match the build.
 * They go when Pages deploys the output of this script.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { listFiles } from '../tests/lib/site.mjs'
import { renderPostPage } from './site/post-page.mjs'
import { format, validateRepo } from './validate-content.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** Files at the root that belong to the tooling, not to the site. */
const NOT_SERVED = new Set(['package.json', 'package-lock.json', 'lighthouserc.json'])

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf-8'))

/** The posts that are generated: those with a body file next to their record. */
export function loadPosts(repoDir) {
  const dir = path.join(repoDir, 'content/posts')
  return fs.readdirSync(dir).filter((name) => name.endsWith('.html')).sort().map((name) => {
    const slug = name.slice(0, -5)
    const record = path.join(dir, `${slug}.json`)
    if (!fs.existsSync(record)) throw new Error(`content/posts/${name}: no record content/posts/${slug}.json`)
    const comments = path.join(repoDir, 'content/comments', `${slug}.json`)
    return {
      post: readJson(record),
      body: fs.readFileSync(path.join(dir, name), 'utf-8'),
      comments: fs.existsSync(comments) ? readJson(comments) : [],
    }
  })
}

/** Width and height of a raster image; null for an SVG or a post without image. */
async function sizeOf(repoDir, image) {
  if (!image || image.endsWith('.svg')) return null
  const file = path.join(repoDir, image)
  if (!fs.existsSync(file)) throw new Error(`${image}: the image does not exist`)
  const { width, height } = await sharp(file).metadata()
  return { width, height }
}

/** The generated pages: [{ file, html }], site-relative. */
/** The year of the newest post: the copyright line without asking the clock, so a build is repeatable. */
function newestYear(repoDir) {
  const dir = path.join(repoDir, 'content/posts')
  const years = fs.readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => Number(String(readJson(path.join(dir, name)).date).slice(0, 4)))
  return Math.max(...years.filter(Number.isInteger))
}

export async function renderSite(repoDir, { year = newestYear(repoDir) } = {}) {
  const characters = Object.fromEntries(readJson(path.join(repoDir, 'data/characters.json')).map((c) => [c.id, c]))
  const navSnippet = fs.readFileSync(path.join(repoDir, 'scripts/nav-snippet.html'), 'utf-8')
  const pages = []
  for (const { post, body, comments } of loadPosts(repoDir)) {
    const hero = await sizeOf(repoDir, post.image)
    pages.push({ file: `pages/blog/${post.slug}.html`, html: renderPostPage({ post, body, hero, comments, characters, navSnippet, year }) })
  }
  return pages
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

/** validate → render → copy. Throws with every problem named. */
export async function build(repoDir, outDir, options) {
  const { problems } = validateRepo(repoDir)
  if (problems.length) throw new Error(`Content is not valid:\n${problems.map((p) => `  ${format(p)}`).join('\n')}`)
  const pages = await renderSite(repoDir, options)
  fs.rmSync(outDir, { recursive: true, force: true })
  const copied = copySite(repoDir, outDir, pages.map((page) => page.file))
  for (const page of pages) {
    const target = path.join(outDir, page.file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, page.html)
  }
  return { generated: pages.length, copied }
}

/** Generated pages whose committed copy differs from the build. */
export async function stalePages(repoDir, options) {
  const pages = await renderSite(repoDir, options)
  const committed = (file) => (fs.existsSync(path.join(repoDir, file)) ? fs.readFileSync(path.join(repoDir, file), 'utf-8') : null)
  return pages.filter((page) => committed(page.file) !== page.html)
}

async function main(argv) {
  const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '_site'
  if (argv.includes('--check') || argv.includes('--sync')) {
    const stale = await stalePages(ROOT)
    if (argv.includes('--sync')) {
      for (const page of stale) fs.writeFileSync(path.join(ROOT, page.file), page.html)
      console.log(`${stale.length} generated page(s) written into the repository.`)
      return
    }
    for (const page of stale) console.error(`${page.file}: differs from what the build generates`)
    if (stale.length) throw new Error(`${stale.length} generated page(s) stale. Run: node scripts/build-site.mjs --sync`)
    console.log('Generated pages in the repository are current.')
    return
  }
  const started = performance.now()
  const { generated, copied } = await build(ROOT, path.resolve(ROOT, out))
  console.log(`Site built in ${out}: ${generated} page(s) generated, ${copied} file(s) copied, ${Math.round(performance.now() - started)} ms.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
