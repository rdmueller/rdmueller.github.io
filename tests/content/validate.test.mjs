import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COLLECTIONS, SCHEMA_DIR, format, loadValidator, validateEntries, validateComments, validateReferences, validateRepo, validateTags } from '../../scripts/validate-content.mjs'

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
  for (const url of ['https://www.javaland.eu/x', 'pages/talks/dark-factory-risikoklasse.html', 'pages/talks/x.html#abstract']) {
    assert.deepEqual(validateEntries([talk({ url })], TALKS, schemaOf), [], url)
  }
  for (const url of ['javascript:alert(1)', '/pages/talks/x.html', '../secret.html', 'ftp://example.org/x']) {
    assert.deepEqual(validateEntries([talk({ url })], TALKS, schemaOf).map((p) => p.field), ['url'], url)
  }
})

test('#246: a form that is not allowed is answered with the forms that are', () => {
  const [problem] = validateEntries([talk({ url: '/pages/talks/x.html' })], TALKS, schemaOf)
  assert.match(problem.reason, /matches none of the allowed forms — Event page \(http or https address\), or the abstract page on this site/)
})

test('#246: a talk must name a conference that exists; an alias means one conference', () => {
  const conferences = [{ id: 'javaland', name: 'JavaLand', aliases: ['JavaLand'] }, { id: 'jax', name: 'JAX', aliases: ['JAX', 'javaland'] }]
  const problems = validateReferences([talk({ conference: 'javaland' }), talk({ conference: 'java-land' })], conferences)
  assert.deepEqual(problems.map((p) => [p.file, p.entry, p.field]), [
    ['data/talks.json', '#2 "2026-10-23 Docs-as-Code"', 'conference'],
    ['data/conferences.json', '#2 "JAX"', 'aliases'],
  ])
  assert.match(problems[1].reason, /"javaland" belongs to #1 "JavaLand" already/)
})

test('#246: a logo may come from this site or from an http address; entries that are no objects do not crash', () => {
  const conference = { id: 'x', name: 'X', aliases: ['X'], url: 'https://x.example', location: 'Online', inverted: false }
  assert.deepEqual(validateEntries([{ ...conference, logo: 'images/conferences/x.png' }, { ...conference, id: 'y', logo: 'https://x.example/logo.svg' }], CONFERENCES, schemaOf), [])
  assert.equal(validateEntries([null, 'talk', { title: { de: 'x' }, date: '2026-01-01', type: 'Talk' }], TALKS, schemaOf).length >= 3, true)
})

test('#246: two conferences must not share an id', () => {
  const conference = { id: 'javaland', name: 'JavaLand', aliases: ['JavaLand'], url: 'https://www.javaland.eu', location: 'Brühl', inverted: false }
  const problems = validateEntries([conference, { ...conference, name: 'JavaLand 2' }], CONFERENCES, schemaOf)
  assert.deepEqual(problems.map((p) => [p.entry, p.field]), [['#2 "JavaLand 2"', 'id']])
  assert.match(problems[0].reason, /is used by #1 "JavaLand" already/)
})

test('#246: a file that is no list, or no JSON, is a problem and not a crash', () => {
  assert.equal(validateEntries({}, TALKS, schemaOf)[0].reason, 'must be a list')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'))
  fs.mkdirSync(path.join(dir, 'data'))
  fs.writeFileSync(path.join(dir, 'data/talks.json'), '[{"title": ')
  fs.writeFileSync(path.join(dir, 'data/conferences.json'), '[]')
  fs.writeFileSync(path.join(dir, 'data/tags.json'), '[]')
  fs.writeFileSync(path.join(dir, 'data/characters.json'), '[]')
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'content/posts/a.json'), '{"slug": ')
  const { problems } = validateRepo(dir, schemaOf)
  assert.deepEqual(problems.map((p) => [p.file, p.entry]), [['data/talks.json', '(file)'], ['content/posts', '(file)']])
  assert.match(problems[1].reason, /^a\.json: /)
  fs.rmSync(dir, { recursive: true })
})

test('#247: the posts are one record per file, and a record is named after its slug', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'))
  fs.mkdirSync(path.join(dir, 'data'))
  for (const file of ['talks', 'conferences']) fs.writeFileSync(path.join(dir, `data/${file}.json`), '[]')
  fs.writeFileSync(path.join(dir, 'data/tags.json'), '[{"name": "A"}]')
  fs.writeFileSync(path.join(dir, 'data/characters.json'), '[]')
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  const post = { slug: 'a', title: 'A', description: 'x'.repeat(60), date: '2026-01-02', lang: 'de', tags: ['A'], image: 'images/a.png', imageAlt: 'A', series: 'ralf' }
  fs.writeFileSync(path.join(dir, 'content/posts/a.json'), JSON.stringify(post))
  fs.writeFileSync(path.join(dir, 'content/posts/b.json'), JSON.stringify({ ...post, slug: 'c', tags: [] }))
  fs.writeFileSync(path.join(dir, 'content/posts/CONFLICTS.md'), '# no record')
  const { problems, entries } = validateRepo(dir, schemaOf)
  assert.equal(entries, 3)
  assert.deepEqual(problems.map((p) => [p.entry, p.field]), [['#2 "c"', 'tags'], ['#2 "c" (b.json)', 'slug']])
  assert.match(problems[1].reason, /must be the file name without \.json/)
  fs.rmSync(dir, { recursive: true })
})

test('#246: the data of the site is valid', () => {
  const { problems, entries } = validateRepo(REPO, schemaOf)
  assert.deepEqual(problems.map(format), [])
  assert.equal(entries, JSON.parse(fs.readFileSync(path.join(REPO, 'data/talks.json'), 'utf-8')).length +
    JSON.parse(fs.readFileSync(path.join(REPO, 'data/conferences.json'), 'utf-8')).length +
    JSON.parse(fs.readFileSync(path.join(REPO, 'data/tags.json'), 'utf-8')).length +
    JSON.parse(fs.readFileSync(path.join(REPO, 'data/characters.json'), 'utf-8')).length +
    validateComments(REPO, schemaOf).entries +
    fs.readdirSync(path.join(REPO, 'content/posts')).filter((name) => name.endsWith('.json')).length)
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

const VOCABULARY = [{ name: 'GenAI', aliases: ['AI', 'KI'] }, { name: 'Agentic Coding', aliases: ['AI Coding'] }, { name: 'arc42' }]

test('#248: a tag that is not in the vocabulary fails, and the allowed tags are listed', () => {
  const [problem, ...rest] = validateTags([{ slug: 'a', tags: ['GenAI', 'Vibe Coding'] }], VOCABULARY)
  assert.deepEqual(rest, [])
  assert.deepEqual([problem.file, problem.entry, problem.field], ['content/posts', '#1 "a"', 'tags'])
  assert.equal(problem.reason, '"Vibe Coding" is no tag. Allowed: Agentic Coding, arc42, GenAI. A new tag goes into data/tags.json first.')
})

test('#248: a merged or differently spelled tag is answered with the tag to write', () => {
  const reasons = validateTags([{ slug: 'a', tags: ['Ai Coding', 'KI', 'genai', 'Arc42', 'arc42'] }], VOCABULARY).map((p) => p.reason)
  assert.deepEqual(reasons, ['"Ai Coding" is no tag: write "Agentic Coding"', '"KI" is no tag: write "GenAI"',
    '"genai" is no tag: write "GenAI"', '"Arc42" is no tag: write "arc42"'])
})

test('#248: a spelling means one tag', () => {
  const problems = validateTags([], [{ name: 'GenAI', aliases: ['AI'] }, { name: 'LLM', aliases: ['ai', 'genai'] }])
  assert.deepEqual(problems.map((p) => [p.entry, p.reason]), [['#2 "LLM"', '"ai" is "GenAI" already'], ['#2 "LLM"', '"genai" is "GenAI" already']])
})

test('#248: two tags must not share a name; a post in the repository with an unknown tag fails npm run validate', () => {
  assert.match(validateEntries([{ name: 'GenAI' }, { name: 'GenAI' }], COLLECTIONS.find((c) => c.entity === 'tag'), schemaOf)[0].reason, /is used by #1 "GenAI" already/)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'))
  fs.mkdirSync(path.join(dir, 'data'))
  for (const file of ['talks', 'conferences']) fs.writeFileSync(path.join(dir, `data/${file}.json`), '[]')
  fs.writeFileSync(path.join(dir, 'data/tags.json'), JSON.stringify(VOCABULARY))
  fs.writeFileSync(path.join(dir, 'data/characters.json'), '[]')
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  const post = { slug: 'a', title: 'A', description: 'x'.repeat(60), date: '2026-01-02', lang: 'de', tags: ['Ai Coding'], image: 'images/a.png', imageAlt: 'A', series: 'ralf' }
  fs.writeFileSync(path.join(dir, 'content/posts/a.json'), JSON.stringify(post))
  assert.deepEqual(validateRepo(dir, schemaOf).problems.map(format), ['content/posts: entry #1 "a": field tags "Ai Coding" is no tag: write "Agentic Coding"'])
  fs.rmSync(dir, { recursive: true })
})

test('#248: two tags that differ only by case are one too many; what is no text is left to the schema', () => {
  const problems = validateTags([{ slug: 'a', tags: [null, 'GenAI ', 5] }], [{ name: 'GenAI', aliases: [null] }, { name: 'genai' }, { name: 5 }])
  assert.deepEqual(problems.map((p) => [p.file, p.entry, p.reason]), [
    ['data/tags.json', '#2 "genai"', 'differs from "GenAI" only by case'],
    ['content/posts', '#1 "a"', '"GenAI " is no tag: write "GenAI"'],
  ])
})

test('#248: a broken vocabulary is one problem, not one per post', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'))
  fs.mkdirSync(path.join(dir, 'data'))
  for (const file of ['talks', 'conferences']) fs.writeFileSync(path.join(dir, `data/${file}.json`), '[]')
  fs.writeFileSync(path.join(dir, 'data/tags.json'), '[{"name": ')
  fs.writeFileSync(path.join(dir, 'data/characters.json'), '[]')
  fs.mkdirSync(path.join(dir, 'content/posts'), { recursive: true })
  const post = { slug: 'a', title: 'A', description: 'x'.repeat(60), date: '2026-01-02', lang: 'de', tags: ['GenAI'], image: 'images/a.png', imageAlt: 'A', series: 'ralf' }
  fs.writeFileSync(path.join(dir, 'content/posts/a.json'), JSON.stringify(post))
  assert.deepEqual(validateRepo(dir, schemaOf).problems.map((p) => [p.file, p.entry]), [['data/tags.json', '(file)']])
  fs.rmSync(dir, { recursive: true })
})

function commentsRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-'))
  fs.mkdirSync(path.join(dir, 'content/comments'), { recursive: true })
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'content/comments', name), typeof content === 'string' ? content : JSON.stringify(content))
  return dir
}
const POSTS = [{ slug: 'a' }]
const CHARACTERS = [{ id: 'elfi' }, { id: 'ringo' }]

test('#249: the comments of a post are a list by characters; replies count', () => {
  const dir = commentsRepo({ 'a.json': [{ author: 'elfi', text: 'One.', likes: ['🐿️ Ringo'], replies: [{ author: 'ringo', role: 'Guest', text: 'Two.' }] }, { author: 'ringo', text: 'Three.' }] })
  assert.deepEqual(validateComments(dir, schemaOf, POSTS, CHARACTERS), { problems: [], entries: 3 })
  fs.rmSync(dir, { recursive: true })
})

test('#249: a comment by nobody, for no post, without text or in a broken file is a problem', () => {
  const dir = commentsRepo({
    'a.json': [{ author: 'elfi', text: 'One.', replies: [{ author: 'lala', text: 'Two.' }] }, { author: 'ringo' }, { author: 'Elfi Wang', text: 'x' }],
    'b.json': [{ author: 'elfi', text: 'One.' }],
    'c.json': '[{"author": ',
    'd.json': { author: 'elfi', text: 'no list' },
  })
  const { problems } = validateComments(dir, schemaOf, [...POSTS, { slug: 'c' }, { slug: 'd' }], CHARACTERS)
  assert.deepEqual(problems.map((p) => [p.file, p.entry, p.field]), [
    ['content/comments/a.json', '#2', 'text'],
    ['content/comments/a.json', '#3', 'author'],
    ['content/comments/a.json', '#1', 'author'],
    ['content/comments/a.json', '#3', 'author'],
    ['content/comments/b.json', '(file)', '(file)'],
    ['content/comments/c.json', '(file)', '(file)'],
    ['content/comments/d.json', '(file)', '(file)'],
  ])
  assert.match(problems[2].reason, /is "lala": no character has this id/)
  assert.match(problems[4].reason, /no post has the slug "b"/)
  assert.equal(problems[6].reason, 'must be a list')
  fs.rmSync(dir, { recursive: true })
})

test('#249: two characters must not share an id', () => {
  const character = { id: 'elfi', name: 'Elfi Wang', avatar: 'images/blog/elfi/avatar-elfi.png', role: 'Author' }
  const problems = validateEntries([character, { ...character, name: 'Other' }], COLLECTIONS.find((c) => c.entity === 'character'), schemaOf)
  assert.match(problems[0].reason, /is used by #1 "Elfi Wang" already/)
})

test('#249: an answer has no answers of its own — the page would not show them', () => {
  const dir = commentsRepo({ 'a.json': [{ author: 'elfi', text: 'One.', replies: [{ author: 'ringo', text: 'Two.', replies: [{ author: 'elfi', text: 'Three.' }] }] }] })
  const { problems } = validateComments(dir, schemaOf, POSTS, CHARACTERS)
  assert.deepEqual(problems.map((p) => [p.entry, p.field]), [['#1', 'replies.0.replies']])
  fs.rmSync(dir, { recursive: true })
})
