/**
 * Images as a reader's connection needs them (story #222, ADR-004).
 *
 * The repository holds every image once, as its original. The build makes
 * smaller WebP variants of the raster images a page shows, and the pages ask
 * for those. The originals are still deployed, under their old addresses:
 * other sites link to them. Nothing is written back to a source.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { SITE_URL } from './frame.mjs'

/** The widths a responsive image is offered in. */
export const WIDTHS = [480, 960, 1600]
/** The widest an image is shown: the hero of an article. */
const SHOWN = 800
/** An image lighter than this is served as it is. */
const LIGHT = 30 * 1024
/** A link preview: wide enough for every platform, light enough for their crawlers. */
export const PREVIEW = { width: 1200, bytes: 300 * 1024 }
/** Where the variants lie in the site: a folder of their own, the path of the original below it. */
export const VARIANTS = 'v'

const RASTER = /\.(png|jpe?g)$/i
const QUALITY = 80

/** The address of a variant: v/<path of the original>.<width>.<format>. The whole name of the original: a.png and a.jpg are two images. */
export const variantOf = (file, width, format = 'webp') => `${VARIANTS}/${file}.${width}.${format}`

/**
 * Which variants an <img> asks for.
 * @param image  {width, height, bytes} of the original
 * @param shown  the width the page states for the image, if it is narrower than the original: a fixed size
 * @returns {{src: number, srcset: number[]} | null} widths; null: serve the original
 */
export function planFor(image, shown) {
  if (image.bytes <= LIGHT) return null
  // A fixed size: one variant, sharp on a dense screen.
  if (shown) return { src: Math.min(image.width, shown * 2), srcset: [] }
  // The steps clearly below the original, and the original's own width on top:
  // an image is never shown from fewer pixels than it has, up to the widest step.
  const steps = WIDTHS.filter((width) => width * 1.2 <= image.width)
  const widths = image.width <= WIDTHS.at(-1) ? [...steps, image.width] : steps
  if (widths.length === 1) return { src: widths[0], srcset: [] }
  // A browser without srcset gets the width that fills the widest place on a plain screen.
  return { src: widths.find((width) => width >= SHOWN) ?? widths.at(-1), srcset: widths }
}

const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
/** An <img> tag as a whole: a ">" inside a quoted value does not end it. */
const IMG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi
/** Where a page shows no markup of its own: comments, scripts, styles. An <img there is text. */
const NO_MARKUP = /<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi

/** The attributes of a tag, each with its value and its place in the tag. */
// The first match is the name of the tag itself.
const attributesOf = (tag) => new Map([...tag.matchAll(ATTRIBUTE)].slice(1)
  .map((found) => [found[1].toLowerCase(), { value: found[2] ?? found[3] ?? found[4] ?? '', at: found.index, length: found[0].length }]))

/** The markup of a page with `change` applied, and what is no markup left alone. */
function inMarkup(html, change) {
  let at = 0
  let out = ''
  for (const found of html.matchAll(NO_MARKUP)) {
    out += change(html.slice(at, found.index)) + found[0]
    at = found.index + found[0].length
  }
  return out + change(html.slice(at))
}

/** From a page to a file of the site, as an address the page can use. */
const from = (page, file) => path.posix.relative(path.posix.dirname(`/${page}`), `/${file}`)

/** The file an address on a page names, or null: another host, data, a fragment. */
function localFile(page, address) {
  if (!address || /^[a-z][a-z0-9+.-]*:|^\/\/|^#/i.test(address)) return null
  const resolved = address.startsWith('/') ? address.slice(1) : path.posix.join(path.posix.dirname(page), address)
  try {
    return decodeURI(resolved.split(/[?#]/)[0])
  } catch {
    return null
  }
}

/**
 * A page with its images as variants.
 * @param html   the page
 * @param page   its path in the site
 * @param lookup (file) => {width, height, bytes} of a raster original, or null
 * @returns {{html: string, wanted: {source: string, width: number, format: string, file: string}[]}}
 */
export function rewriteImages(html, page, lookup) {
  const wanted = new Map()
  const want = (source, width, format = 'webp') => {
    const file = variantOf(source, width, format)
    wanted.set(file, { source, width, format, file })
    return file
  }
  let first = true
  const images = inMarkup(html, (markup) => markup.replace(IMG, (tag) => {
    const attributes = attributesOf(tag)
    const source = localFile(page, attributes.get('src')?.value)
    const image = source && RASTER.test(source) && !attributes.has('srcset') ? lookup(source) : null
    if (!image) return tag
    // The first image of a page is what a reader waits for; every later one may wait for the reader.
    const lazy = first || attributes.has('loading') ? '' : ' loading="lazy"'
    first = false
    const stated = Number(attributes.get('width')?.value)
    const plan = planFor(image, stated > 0 && stated < image.width ? stated : undefined)
    const size = attributes.has('width') || attributes.has('height') ? '' : ` width="${image.width}" height="${image.height}"`
    if (!plan) return (size + lazy) ? tag.replace(/\s*\/?>$/, `${size}${lazy}>`) : tag
    const address = (width) => encodeURI(from(page, want(source, width)))
    // A page that knows how wide it shows an image says so itself; otherwise the widest place of the layout counts.
    const sizes = attributes.has('sizes') ? '' : ` sizes="(max-width: ${SHOWN}px) 100vw, ${SHOWN}px"`
    const srcset = plan.srcset.length > 1 ? ` srcset="${plan.srcset.map((width) => `${address(width)} ${width}w`).join(', ')}"${sizes}` : ''
    // Only the attribute src itself is replaced, wherever else the letters "src=" stand.
    const src = attributes.get('src')
    return `${tag.slice(0, src.at)}src="${address(plan.src)}"${srcset}${tag.slice(src.at + src.length)}`.replace(/\s*\/?>$/, `${size}${lazy}>`)
  }))
  // What a link preview loads: light, and wide enough.
  const previews = images.replace(/<meta\b[^>]*\b(?:property="og:image"|name="twitter:image")[^>]*>/gi, (tag) => {
    const address = attributesOf(tag).get('content')?.value ?? ''
    const source = address.startsWith(SITE_URL) ? address.slice(SITE_URL.length) : null
    const image = source && RASTER.test(source) ? lookup(source) : null
    if (!image || (image.bytes <= PREVIEW.bytes && image.width <= PREVIEW.width)) return tag
    // A tall image is fitted by its height: the preview stays within a square of the preview's width.
    const width = Math.min(image.width, PREVIEW.width, Math.floor(image.width * PREVIEW.width / image.height))
    return tag.replace(address, SITE_URL + want(source, width, 'jpg'))
  })
  return { html: previews, wanted: [...wanted.values()] }
}

/** Change this when the way a variant is made changes: cached variants of the old way are then left unused. */
const RECIPE = `r2-q${QUALITY}-sharp${sharp.versions.sharp}-vips${sharp.versions.vips}`

const encoders = {
  webp: (image) => image.webp({ quality: QUALITY }),
  jpg: (image) => image.flatten({ background: '#ffffff' }).jpeg({ quality: QUALITY, mozjpeg: true }),
}

/**
 * The bytes of a variant. Made once per original and kept in the cache: the
 * name of a cached file is the hash of the original and what was asked of it.
 */
async function variant(original, { width, format }, cacheDir) {
  // Whatever decides the bytes of a variant is part of its name: the original, the recipe, the encoder.
  const hash = crypto.createHash('sha1').update(original).digest('hex')
  const cached = path.join(cacheDir, `${hash}-${width}-${RECIPE}.${format}`)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  // rotate(): a photo that says it lies on its side is turned upright, as a browser shows the original.
  const content = await encoders[format](sharp(original).rotate().resize({ width, withoutEnlargement: true })).toBuffer()
  // Several builds may run at once: a file appears whole or not at all.
  fs.mkdirSync(cacheDir, { recursive: true })
  const partial = `${cached}.${process.pid}.tmp`
  fs.writeFileSync(partial, content)
  fs.renameSync(partial, cached)
  return content
}

/** Width, height and bytes of the raster originals pages name; asked once per file. */
async function measure(repoDir, files) {
  const known = new Map()
  await Promise.all(files.map(async (file) => {
    const full = path.join(repoDir, file)
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return
    const { width, height, orientation } = await sharp(full).metadata()
    // A photo that lies on its side is shown upright: its width is its stored height.
    const upright = (orientation ?? 1) < 5
    known.set(file, { width: upright ? width : height, height: upright ? height : width, bytes: fs.statSync(full).size })
  }))
  return known
}

const RASTER_ADDRESS = /(?:src\s*=\s*|content\s*=\s*)["']?([^"'\s>]+\.(?:png|jpe?g))/gi

/**
 * The pages of the site with their images as variants, and the variants.
 * @param pages [{file, html}] every HTML page of the site
 * @returns {{pages: {file, html}[], variants: {file, html: Buffer}[]}} only the pages that changed
 */
export async function withImages(repoDir, pages, cacheDir = path.join(repoDir, '.cache', 'images')) {
  const named = new Set()
  for (const { file, html } of pages) {
    for (const [, address] of html.matchAll(RASTER_ADDRESS)) {
      const local = address.startsWith(SITE_URL) ? address.slice(SITE_URL.length) : localFile(file, address)
      if (local) named.add(local)
    }
  }
  const known = await measure(repoDir, [...named])
  const lookup = (file) => known.get(file) ?? null
  const changed = []
  const wanted = new Map()
  for (const { file, html } of pages) {
    const rewritten = rewriteImages(html, file, lookup)
    if (rewritten.html === html) continue
    changed.push({ file, html: rewritten.html })
    for (const want of rewritten.wanted) wanted.set(want.file, want)
  }
  const originals = new Map()
  const bytesOf = (source) => originals.get(source) ?? originals.set(source, fs.readFileSync(path.join(repoDir, source))).get(source)
  const variants = []
  const queue = [...wanted.values()].sort((a, b) => a.file.localeCompare(b.file))
  // A few at a time: an original of several megabytes is decoded for each variant.
  for (let at = 0; at < queue.length; at += 8) {
    variants.push(...await Promise.all(queue.slice(at, at + 8).map(async (want) => ({ file: want.file, html: await variant(bytesOf(want.source), want, cacheDir) }))))
  }
  return { pages: changed, variants }
}
