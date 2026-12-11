#!/usr/bin/env node
/**
 * A new post, ready to be written (story #254): the record content/posts/<slug>.json,
 * the body <slug>.html and, from a source image, the hero image with its thumbnail.
 * What only the author knows stands there as a placeholder; the validation
 * refuses a post that still carries one.
 *
 * Usage: npm run new:post -- <slug> --title "<title>" [--lang de|en] [--series ralf|elfi] [--image <file>]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PLACEHOLDER } from './validate-content.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const USAGE = 'Usage: npm run new:post -- <slug> --title "<title>" [--lang de|en] [--series ralf|elfi] [--image <file>]'
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const IMAGE = /\.(png|jpe?g)$/i
/** Where the hero image of a series lies. Only Ralf's Corner shows thumbnails: its index is built. */
const IMAGE_DIR = { ralf: 'images/blog/linkedin', elfi: 'images/blog/elfi' }
const THUMB = { width: 240, height: 160 }

export function parseArgs(argv) {
  const args = [...argv]
  const given = { lang: 'en', series: 'ralf' }
  while (args.length) {
    const arg = args.shift()
    const name = /^--(title|lang|series|image)$/.exec(arg)?.[1]
    if (name && Object.hasOwn(given, name) && !['lang', 'series'].includes(name)) throw new Error(`--${name} is given twice. ${USAGE}`)
    if (name && args.length && !args[0].startsWith('--')) given[name] = args.shift()
    else if (!arg.startsWith('--') && given.slug === undefined) given.slug = arg
    else throw new Error(`Unknown or incomplete argument "${arg}". ${USAGE}`)
  }
  if (!given.slug || !given.title) throw new Error(`A post needs a slug and a title. ${USAGE}`)
  if (!SLUG.test(given.slug)) throw new Error(`The slug "${given.slug}" is not small letters and digits, joined by hyphens.`)
  if (!['de', 'en'].includes(given.lang)) throw new Error(`The language "${given.lang}" is neither de nor en.`)
  if (!['ralf', 'elfi'].includes(given.series)) throw new Error(`The series "${given.series}" is neither ralf nor elfi.`)
  if (given.series === 'elfi' && !given.slug.startsWith('elfi-')) throw new Error(`A post of Elfi's Corner has a slug that begins with "elfi-", not "${given.slug}".`)
  if (given.image && !IMAGE.test(given.image)) throw new Error(`The image "${given.image}" is neither PNG nor JPEG.`)
  return given
}

/** Where the hero image of a post lies, and its thumbnail for the blog index. */
export function imagesOf({ slug, series, image }) {
  const hero = `${IMAGE_DIR[series]}/${slug}${path.extname(image).toLowerCase()}`
  return series === 'ralf' ? { hero, thumb: `${IMAGE_DIR.ralf}/thumb/${slug}.jpg` } : { hero }
}

/** The record of a new post. Fields only the author can fill carry the placeholder. */
export function recordOf(given, today) {
  const { slug, title, lang, series, image } = given
  return {
    slug,
    title,
    description: `${PLACEHOLDER}: one or two sentences, 50 to 320 characters, in the language of the post.`,
    date: today,
    lang,
    tags: [],
    image: image ? imagesOf(given).hero : `${PLACEHOLDER}: the hero image, e.g. ${IMAGE_DIR[series]}/${slug}.png`,
    imageAlt: `${PLACEHOLDER}: what the image shows.`,
    series,
  }
}

export const bodyOf = () => `            <div class="article-content">
                <p>${PLACEHOLDER}: write the post.</p>
            </div>
`

/** The files of a new post: path from the repository root and content. */
export function filesOf(given, today) {
  return [
    { file: `content/posts/${given.slug}.json`, content: `${JSON.stringify(recordOf(given, today), null, 2)}\n` },
    { file: `content/posts/${given.slug}.html`, content: bodyOf() },
  ]
}

/** The image files of a new post, read and resized before anything is written: a broken image leaves no trace. */
async function imageFilesOf(given) {
  if (!given.image) return []
  if (!fs.existsSync(given.image)) throw new Error(`The image ${given.image} does not exist.`)
  const { default: sharp } = await import('sharp')
  const { hero, thumb } = imagesOf(given)
  const content = fs.readFileSync(given.image)
  try {
    await sharp(content).metadata()
    if (!thumb) return [{ file: hero, content }]
    return [{ file: hero, content }, { file: thumb, content: await sharp(content).resize(THUMB.width, THUMB.height, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer() }]
  } catch (error) {
    throw new Error(`The image ${given.image} cannot be read: ${error.message}`)
  }
}

/** The day of the author, not of UTC: a post written after midnight carries today's date. */
const localDay = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

function write(repoDir, files) {
  for (const { file, content } of files) {
    fs.mkdirSync(path.join(repoDir, path.dirname(file)), { recursive: true })
    fs.writeFileSync(path.join(repoDir, file), content)
  }
}

/** @param from the folder a relative image path starts from: under npm the folder the author stands in */
export async function newPost(argv, repoDir = ROOT, today = localDay(), from = process.env.INIT_CWD ?? process.cwd()) {
  const given = parseArgs(argv)
  if (given.image) given.image = path.resolve(from, given.image)
  const files = [...filesOf(given, today), ...await imageFilesOf(given)]
  const taken = files.map(({ file }) => file).filter((file) => fs.existsSync(path.join(repoDir, file)))
  if (taken.length) throw new Error(`Nothing written, these files exist already: ${taken.join(', ')}`)
  write(repoDir, files)
  return files.map(({ file }) => file)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  newPost(process.argv.slice(2)).then((files) => {
    console.log(`New post:\n${files.map((file) => `  ${file}`).join('\n')}`)
    console.log(`Fill in every ${PLACEHOLDER}, choose tags from data/tags.json, then: npm run build:site`)
    if (files.some((file) => /\/elfi-[^/]*\.json$/.test(file))) console.log("Elfi's Corner is written by hand: link the post in pages/elfi.html.")
  }).catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
