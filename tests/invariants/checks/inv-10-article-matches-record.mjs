import fs from 'node:fs'
import path from 'node:path'
import { shareImage } from '../../../scripts/site/share.mjs'
import { comparable, same, sourcesOfDocument } from '../../../scripts/extract-post-metadata.mjs'

const POST = /^pages\/blog\/([^/]+)\.html$/

const SHARED = new Set(['og:image', 'twitter:image'])
/** What a place of the page has to say: the record, but a link preview names a raster picture for an SVG hero. */
const expected = (record, field, source) =>
  (field === 'image' && SHARED.has(source) && typeof record.image === 'string' ? shareImage(record.image) : record[field])

/** Where the article says something else than its record: "title: <title>, og:title". */
export function divergence(record, sources) {
  const found = []
  for (const [field, bySource] of Object.entries(sources)) {
    const off = Object.entries(bySource)
      .filter(([source, value]) => value !== undefined && (record[field] === undefined || !same(comparable(field, value), comparable(field, expected(record, field, source)))))
      .map(([source]) => source)
    if (off.length) found.push(`${field}: ${off.join(', ')}`)
  }
  return found
}

/**
 * INV-10: an article says what its record says. (Story #247)
 *
 * The record in content/posts is the source. Until the pipeline writes the
 * pages from the records, a page that agrees with its record must stay so,
 * and a new post needs a record. A page in the baseline is not held: the
 * ratchet counts pages, not fields.
 */
export default {
  id: 'INV-10',
  title: 'an article says what its record in content/posts says',
  hint: 'the record content/posts/<slug>.json is the source — change the page so that every place states the value of the record ' +
    '(a new post: write the record first).',
  appliesTo: (page) => POST.test(page.path) && !page.isRedirect,
  prepare(siteDir) {
    const dir = path.join(siteDir, 'content', 'posts')
    this.records = new Map()
    if (!fs.existsSync(dir)) return
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.json'))) {
      // A record that cannot be read fails its own page, by name — not the whole check.
      try {
        this.records.set(file.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')))
      } catch (error) {
        this.records.set(file.slice(0, -5), new Error(`content/posts/${file} cannot be read: ${error.message}`))
      }
    }
  },
  check(page) {
    const slug = POST.exec(page.path)[1]
    const record = this.records?.get(slug)
    if (!record) return `no record content/posts/${slug}.json`
    if (record instanceof Error) return record.message
    const found = divergence(record, sourcesOfDocument(slug, page.$))
    return found.length ? `says something else than the record — ${found.join('; ')}` : null
  },
}
