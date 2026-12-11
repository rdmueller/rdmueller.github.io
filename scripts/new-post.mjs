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
export const IMAGE_DIR = 'images/blog/linkedin'
const THUMB = { width: 240, height: 160 }

export function parseArgs(argv) {
  const args = [...argv]
  const given = { lang: 'en', series: 'ralf' }
  while (args.length) {
    const arg = args.shift()
    const name = /^--(title|lang|series|image)$/.exec(arg)?.[1]
    if (name && args.length) given[name] = args.shift()
    else if (!arg.startsWith('--') && given.slug === undefined) given.slug = arg
    else throw new Error(`Unknown or incomplete argument "${arg}". ${USAGE}`)
  }
  if (!given.slug || !given.title) throw new Error(`A post needs a slug and a title. ${USAGE}`)
  if (!SLUG.test(given.slug)) throw new Error(`The slug "${given.slug}" is not small letters and digits, joined by hyphens.`)
  if (!['de', 'en'].includes(given.lang)) throw new Error(`The language "${given.lang}" is neither de nor en.`)
  if (!['ralf', 'elfi'].includes(given.series)) throw new Error(`The series "${given.series}" is neither ralf nor elfi.`)
  if (given.image && !IMAGE.test(given.image)) throw new Error(`The image "${given.image}" is neither PNG nor JPEG.`)
  return given
}

/** Where the hero image of a post lies, and its thumbnail for the blog index. */
export const imagesOf = (slug, source) => ({
  hero: `${IMAGE_DIR}/${slug}${path.extname(source).toLowerCase()}`,
  thumb: `${IMAGE_DIR}/thumb/${slug}.jpg`,
})

/** The record of a new post. Fields only the author can fill carry the placeholder. */
export function recordOf({ slug, title, lang, series, image }, today) {
  return {
    slug,
    title,
    description: `${PLACEHOLDER}: one or two sentences, 50 to 320 characters, in the language of the post.`,
    date: today,
    lang,
    tags: [],
    image: image ? imagesOf(slug, image).hero : `${PLACEHOLDER}: the hero image, e.g. ${IMAGE_DIR}/${slug}.jpg`,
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

async function writeImages(repoDir, { slug, image }) {
  const { default: sharp } = await import('sharp')
  const { hero, thumb } = imagesOf(slug, image)
  fs.mkdirSync(path.join(repoDir, path.dirname(thumb)), { recursive: true })
  fs.copyFileSync(image, path.join(repoDir, hero))
  await sharp(image).resize(THUMB.width, THUMB.height, { fit: 'cover' }).jpeg({ quality: 80 }).toFile(path.join(repoDir, thumb))
  return [hero, thumb]
}

export async function newPost(argv, repoDir = ROOT, today = new Date().toISOString().slice(0, 10)) {
  const given = parseArgs(argv)
  if (given.image) given.image = path.resolve(given.image)
  const files = filesOf(given, today)
  const taken = files.map(({ file }) => file).filter((file) => fs.existsSync(path.join(repoDir, file)))
  if (taken.length) throw new Error(`The post "${given.slug}" exists already: ${taken.join(', ')}`)
  if (given.image && !fs.existsSync(given.image)) throw new Error(`The image ${given.image} does not exist.`)
  for (const { file, content } of files) fs.writeFileSync(path.join(repoDir, file), content)
  const images = given.image ? await writeImages(repoDir, given) : []
  return [...files.map(({ file }) => file), ...images]
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  newPost(process.argv.slice(2)).then((files) => {
    console.log(`New post:\n${files.map((file) => `  ${file}`).join('\n')}`)
    console.log(`Fill in every ${PLACEHOLDER}, choose tags from data/tags.json, then: npm run build:site`)
  }).catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
