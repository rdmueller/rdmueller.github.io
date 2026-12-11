import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COLLECTIONS, SCHEMA_DIR, format, loadValidator, validateEntries, validateRepo } from '../../scripts/validate-content.mjs'

// Story #246: the content model as schemas, and a validation that names file, entry and field.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const schemaOf = loadValidator()
const [TALKS, CONFERENCES] = COLLECTIONS
const talk = (extra = {}) => ({ title: 'Docs-as-Code', event: 'JavaLand', location: 'Brühl', date: '2026-10-23', type: 'Talk', ...extra })
const post = (extra = {}) => ({
  slug: 'genai-guide', title: 'A Guide for the Age of GenAI', date: '2026-12-11', lang: 'en', tags: ['GenAI'], series: 'ralf',
  description: 'A one-page guide for the next few years: what changes when every customer brings an assistant.',
  image: 'images/blog/linkedin/genai-guide.jpg', imageAlt: 'A signpost', ...extra })
const valid = (entity, value) => {
  const validate = schemaOf(entity)
  return validate(value) ? true : validate.errors.map((e) => `${e.instancePath} ${e.message}`).join('; ')
}

test('#246 AC: a talk with date "23.10.2026" fails and names file, entry and field', () => {
  const problems = validateEntries([talk(), talk({ date: '23.10.2026' })], TALKS, schemaOf)
  assert.equal(problems.length, 1)
  assert.deepEqual({ file: problems[0].file, entry: problems[0].entry, field: problems[0].field },
    { file: 'data/talks.json', entry: '#2 "23.10.2026 Docs-as-Code"', field: 'date' })
  assert.match(format(problems[0]), /^data\/talks\.json: entry #2 "23\.10\.2026 Docs-as-Code": field date is "23\.10\.2026"/)
})

test('#246: a date that looks right but does not exist fails', () => {
  assert.equal(validateEntries([talk({ date: '2026-02-30' })], TALKS, schemaOf)[0].field, 'date')
})

test('#246: a missing field, an unknown field and an unknown type are named', () => {
  const { title, ...untitled } = talk()
  assert.deepEqual(validateEntries([untitled], TALKS, schemaOf).map((p) => `${p.field} ${p.reason}`), ['title is missing'])
  assert.deepEqual(validateEntries([talk({ vidoe: 'https://youtu.be/x' })], TALKS, schemaOf).map((p) => `${p.field} ${p.reason}`),
    ['vidoe is not a field of the model'])
  assert.match(validateEntries([talk({ type: 'Vortrag' })], TALKS, schemaOf)[0].reason, /^is "Vortrag", allowed: Talk, Workshop/)
})

test('#246: an empty string is not a value; unknown is said by leaving the field out', () => {
  assert.deepEqual(validateEntries([talk({ url: '' }), talk({ location: '' })], TALKS, schemaOf).map((p) => p.field), ['url', 'location'])
  const { event, location, ...bare } = talk()
  assert.deepEqual(validateEntries([bare], TALKS, schemaOf), [])
})

test('#246: a talk links to an event page or to an abstract on this site, nothing else', () => {
  for (const url of ['https://www.javaland.eu/x', 'pages/talks/dark-factory-risikoklasse.html']) {
    assert.deepEqual(validateEntries([talk({ url })], TALKS, schemaOf), [], url)
  }
  for (const url of ['javascript:alert(1)', '/pages/talks/x.html', '../secret.html', 'ftp://example.org/x']) {
    assert.deepEqual(validateEntries([talk({ url })], TALKS, schemaOf).map((p) => p.field), ['url'], url)
  }
})

test('#246: two conferences must not share an id', () => {
  const conference = { id: 'javaland', name: 'JavaLand', aliases: ['JavaLand'], url: 'https://www.javaland.eu', location: 'Brühl', inverted: false }
  const problems = validateEntries([conference, { ...conference, name: 'JavaLand 2' }], CONFERENCES, schemaOf)
  assert.deepEqual(problems.map((p) => [p.entry, p.field]), [['#2 "JavaLand 2"', 'id']])
  assert.match(problems[0].reason, /is used by #1 "JavaLand" already/)
})

test('#246: a file that is no list, or no JSON, is a problem and not a crash', () => {
  assert.equal(validateEntries({}, TALKS, schemaOf)[0].reason, 'must be a list')
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(fs.mkdtempSync('/tmp/validate-')), 'x'))
  fs.mkdirSync(path.join(dir, 'data'))
  fs.writeFileSync(path.join(dir, 'data/talks.json'), '[{"title": ')
  fs.writeFileSync(path.join(dir, 'data/conferences.json'), '[]')
  const { problems } = validateRepo(dir, schemaOf)
  assert.deepEqual(problems.map((p) => [p.file, p.entry]), [['data/talks.json', '(file)']])
})

test('#246: the data of the site is valid', () => {
  const { problems, entries } = validateRepo(REPO, schemaOf)
  assert.deepEqual(problems.map(format), [])
  assert.ok(entries > 100)
})

test('#246: there is one schema per entity of the model', () => {
  const entities = fs.readdirSync(SCHEMA_DIR).map((file) => file.replace('.schema.json', '')).sort()
  assert.deepEqual(entities, ['character', 'comment', 'conference', 'page', 'post', 'tag', 'talk'])
})

test('#235: a post needs description, tags and a real date; its series is ralf or elfi', () => {
  assert.equal(valid('post', post()), true)
  const { description, ...bare } = post()
  assert.match(valid('post', bare), /required property 'description'/)
  assert.match(valid('post', post({ tags: [] })), /tags must NOT have fewer than 1 items/)
  assert.match(valid('post', post({ date: '11.12.2026' })), /date/)
  assert.match(valid('post', post({ series: 'guest' })), /series/)
  assert.match(valid('post', post({ slug: 'GenAI Guide' })), /slug/)
  assert.match(valid('post', post({ discussion: 218 })), /additional properties/)
  assert.equal(valid('post', post({ linkedin: 'https://www.linkedin.com/posts/x' })), true)
})

test('#235: seed comments belong to the post and name a character; replies nest', () => {
  const comment = { author: 'ringo', text: 'Nuts.', likes: ['🐦 Peter Pigeon'], replies: [{ author: 'elfi', text: 'Indeed.' }] }
  assert.equal(valid('post', post({ comments: [comment] })), true)
  assert.match(valid('post', post({ comments: [{ author: 'Ringo the Squirrel', text: 'x' }] })), /author/)
  assert.match(valid('post', post({ comments: [{ ...comment, replies: [{ author: 'elfi' }] }] })), /required property 'text'/)
  assert.equal(valid('character', { id: 'ringo', name: 'Ringo', avatar: 'images/avatars/avatar-ringo.png', role: 'Neighborhood Squirrel' }), true)
})

test('#235: page and tag', () => {
  assert.equal(valid('page', { title: 'Impressum', description: 'Impressum von Ralf D. Müller', lang: 'de' }), true)
  assert.match(valid('page', { title: 'Impressum', description: 'x', lang: 'fr' }), /lang/)
  assert.equal(valid('tag', { name: 'GenAI', aliases: ['AI', 'KI'] }), true)
})
