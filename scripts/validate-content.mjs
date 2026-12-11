#!/usr/bin/env node
/**
 * Validates the content against its schemas (content/schemas). (Story #246)
 *
 *   node scripts/validate-content.mjs [repoDir]
 *
 * Every problem names file, entry and field. Exit 1 on any problem.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const SCHEMA_DIR = path.resolve(HERE, '..', 'content', 'schemas')

/** Which file holds a list of which entity, and how a person recognises an entry. */
export const COLLECTIONS = [
  { file: 'data/talks.json', entity: 'talk', label: (talk) => [talk.date, talk.title].filter((part) => typeof part === 'string').join(' ') },
  { file: 'data/conferences.json', entity: 'conference', label: (conference) => (typeof conference.name === 'string' ? conference.name : ''), unique: 'id' },
  { file: 'data/tags.json', entity: 'tag', label: (tag) => (typeof tag.name === 'string' ? tag.name : ''), unique: 'name' },
  { file: 'data/characters.json', entity: 'character', label: (character) => (typeof character.name === 'string' ? character.name : ''), unique: 'id' },
  // One file per post: the folder is the list.
  { dir: 'content/posts', file: 'content/posts', entity: 'post', label: (post) => (typeof post.slug === 'string' ? post.slug : ''), unique: 'slug' },
]

export function loadValidator(schemaDir = SCHEMA_DIR) {
  const ajv = new Ajv2020({ allErrors: true, strict: true })
  addFormats(ajv)
  for (const name of fs.readdirSync(schemaDir).filter((file) => file.endsWith('.schema.json')).sort()) {
    ajv.addSchema(JSON.parse(fs.readFileSync(path.join(schemaDir, name), 'utf-8')), name)
  }
  return (entity) => ajv.getSchema(`${entity}.schema.json`)
}

const fieldOf = (error) => {
  const at = error.instancePath.replace(/^\//, '').replace(/\//g, '.')
  if (error.keyword === 'required') return [at, error.params.missingProperty].filter(Boolean).join('.')
  if (error.keyword === 'additionalProperties') return [at, error.params.additionalProperty].filter(Boolean).join('.')
  return at || '(entry)'
}

const reasonOf = (error, value) => {
  if (error.keyword === 'required') return 'is missing'
  if (error.keyword === 'additionalProperties') return 'is not a field of the model'
  if (error.keyword === 'enum') return `is ${JSON.stringify(value)}, allowed: ${error.params.allowedValues.join(', ')}`
  return `is ${JSON.stringify(value)}: ${error.message}`
}

// The description of a field says which forms it allows.
const hintOf = (schema, error) => {
  const description = error.instancePath.split('/').slice(1).reduce((node, key) => node?.properties?.[key], schema)?.description
  return description ? ` — ${description}` : ''
}

const valueAt = (entry, instancePath) =>
  instancePath.split('/').slice(1).reduce((value, key) => value?.[key.replace(/~1/g, '/').replace(/~0/g, '~')], entry)

/**
 * @returns {{file: string, entry: string, field: string, reason: string}[]}
 */
export function validateEntries(entries, { file, entity, label, unique }, schemaOf) {
  if (!Array.isArray(entries)) return [{ file, entry: '(file)', field: '(file)', reason: 'must be a list' }]
  const validate = schemaOf(entity)
  const problems = []
  const seen = new Map()
  entries.forEach((entry, index) => {
    const name = `#${index + 1}${entry && label(entry) ? ` "${label(entry)}"` : ''}`
    if (!validate(entry)) {
      const told = new Set()
      for (const error of validate.errors) {
        // anyOf reports each branch and then itself: one line per field is enough.
        const field = fieldOf(error)
        if (told.has(field) || (error.keyword !== 'anyOf' && validate.errors.some((e) => e.keyword === 'anyOf' && fieldOf(e) === field))) continue
        told.add(field)
        const reason = error.keyword === 'anyOf'
          ? `is ${JSON.stringify(valueAt(entry, error.instancePath))}: matches none of the allowed forms${hintOf(validate.schema, error)}`
          : reasonOf(error, valueAt(entry, error.instancePath))
        problems.push({ file, entry: name, field, reason })
      }
    }
    if (unique && entry?.[unique] !== undefined) {
      if (seen.has(entry[unique])) problems.push({ file, entry: name, field: unique, reason: `${JSON.stringify(entry[unique])} is used by ${seen.get(entry[unique])} already` })
      else seen.set(entry[unique], name)
    }
  })
  return problems
}

/** What no schema can say: a talk names a conference that exists, an alias means one conference. */
export function validateReferences(talks, conferences) {
  const problems = []
  const ids = new Set(conferences.map((conference) => conference?.id))
  talks.forEach((talk, index) => {
    if (talk?.conference !== undefined && !ids.has(talk.conference)) {
      problems.push({ file: 'data/talks.json', entry: `#${index + 1} "${COLLECTIONS[0].label(talk)}"`, field: 'conference',
        reason: `is ${JSON.stringify(talk.conference)}: no conference has this id` })
    }
  })
  const owner = new Map()
  conferences.forEach((conference, index) => {
    const name = `#${index + 1} "${COLLECTIONS[1].label(conference ?? {})}"`
    for (const alias of Array.isArray(conference?.aliases) ? conference.aliases : []) {
      const key = String(alias).toLowerCase()
      if (owner.has(key) && owner.get(key) !== name) {
        problems.push({ file: 'data/conferences.json', entry: name, field: 'aliases', reason: `${JSON.stringify(alias)} belongs to ${owner.get(key)} already` })
      } else owner.set(key, name)
    }
  })
  return problems
}

/**
 * A post may only carry tags of the vocabulary (data/tags.json): the tags on a post are the tags a reader can filter by.
 * Spelling counts. A spelling that was merged into a tag is answered with that tag.
 */
export function validateTags(posts, tags) {
  const problems = []
  const names = tags.map((tag) => tag?.name).filter((name) => typeof name === 'string')
  const allowed = new Set(names)
  const spellings = new Map()
  tags.forEach((tag, index) => {
    if (typeof tag?.name !== 'string') return
    const key = tag.name.toLowerCase()
    if (spellings.has(key)) {
      problems.push({ file: 'data/tags.json', entry: `#${index + 1} "${tag.name}"`, field: 'name', reason: `differs from "${spellings.get(key)}" only by case` })
    } else spellings.set(key, tag.name)
  })
  tags.forEach((tag, index) => {
    if (typeof tag?.name !== 'string') return
    for (const alias of (Array.isArray(tag.aliases) ? tag.aliases : []).filter((value) => typeof value === 'string')) {
      const key = alias.toLowerCase()
      if (spellings.has(key) && spellings.get(key) !== tag.name) {
        problems.push({ file: 'data/tags.json', entry: `#${index + 1} "${tag.name}"`, field: 'aliases',
          reason: `${JSON.stringify(alias)} is "${spellings.get(key)}" already` })
      } else spellings.set(key, tag.name)
    }
  })
  posts.forEach((post, index) => {
    for (const tag of (Array.isArray(post?.tags) ? post.tags : []).filter((value) => typeof value === 'string')) {
      if (allowed.has(tag)) continue
      const known = spellings.get(tag.trim().toLowerCase())
      const reason = known
        ? `${JSON.stringify(tag)} is no tag: write "${known}"`
        : `${JSON.stringify(tag)} is no tag. Allowed: ${[...names].sort((a, b) => a.localeCompare(b)).join(', ')}. A new tag goes into data/tags.json first.`
      problems.push({ file: 'content/posts', entry: `#${index + 1} "${typeof post.slug === 'string' ? post.slug : ''}"`, field: 'tags', reason })
    }
  })
  return problems
}

/** What `npm run new:post` writes where only the author knows the value. */
export const PLACEHOLDER = 'TODO(new:post)'

/** A post that still carries a placeholder, in its record or in its body, is not ready. */
export function validatePlaceholders(repoDir, posts) {
  const problems = []
  posts.forEach((post, index) => {
    const entry = `#${index + 1} "${typeof post?.slug === 'string' ? post.slug : ''}"`
    const reason = `still carries the placeholder ${PLACEHOLDER}: fill it in`
    for (const [field, value] of Object.entries(post ?? {})) {
      if (typeof value === 'string' && value.includes(PLACEHOLDER)) problems.push({ file: 'content/posts', entry, field, reason })
    }
    const body = path.join(repoDir, 'content/posts', `${post?.slug}.html`)
    if (fs.existsSync(body) && fs.readFileSync(body, 'utf-8').includes(PLACEHOLDER)) {
      problems.push({ file: `content/posts/${post.slug}.html`, entry, field: '(body)', reason })
    }
  })
  return problems
}

const recordsIn = (dir) => fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
const readFolder = (dir) => recordsIn(dir).map((name) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'))
  } catch (error) {
    throw new Error(`${name}: ${error.message}`)
  }
})

// A record is found by its file name: content/posts/<slug>.json.
const misnamed = (dir, { file }) => recordsIn(dir).flatMap((name, index) => {
  const slug = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'))?.slug
  return slug === name.slice(0, -5) ? [] : [{ file, entry: `#${index + 1} "${slug}" (${name})`, field: 'slug', reason: `is ${JSON.stringify(slug)}: must be the file name without .json` }]
})

export const COMMENTS_DIR = 'content/comments'
const withReplies = (comment) => [comment, ...(Array.isArray(comment?.replies) ? comment.replies.flatMap(withReplies) : [])]

/**
 * The comments of a post lie next to it: content/comments/<slug>.json, a list.
 * Each comment is by a character (data/characters.json), each file belongs to a post.
 */
export function validateComments(repoDir, schemaOf, posts, characters) {
  const dir = path.join(repoDir, COMMENTS_DIR)
  const problems = []
  let entries = 0
  if (!fs.existsSync(dir)) return { problems, entries }
  const slugs = posts && new Set(posts.map((post) => post?.slug))
  const ids = characters && new Set(characters.map((character) => character?.id))
  for (const name of recordsIn(dir)) {
    const file = `${COMMENTS_DIR}/${name}`
    let comments
    try {
      comments = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'))
    } catch (error) {
      problems.push({ file, entry: '(file)', field: '(file)', reason: error.message })
      continue
    }
    if (slugs && !slugs.has(name.slice(0, -5))) problems.push({ file, entry: '(file)', field: '(file)', reason: `no post has the slug "${name.slice(0, -5)}"` })
    problems.push(...validateEntries(comments, { file, entity: 'comment', label: () => '' }, schemaOf))
    if (!Array.isArray(comments)) continue
    comments.forEach((comment, index) => {
      const all = withReplies(comment)
      entries += all.length
      for (const { author } of all.filter((one) => typeof one?.author === 'string')) {
        if (ids && !ids.has(author)) problems.push({ file, entry: `#${index + 1}`, field: 'author', reason: `is ${JSON.stringify(author)}: no character has this id` })
      }
    })
  }
  return { problems, entries }
}

export function validateRepo(repoDir, schemaOf = loadValidator()) {
  const loaded = {}
  const problems = []
  let entries = 0
  for (const collection of COLLECTIONS) {
    const file = path.join(repoDir, collection.file)
    let data
    try {
      data = collection.dir ? readFolder(file) : JSON.parse(fs.readFileSync(file, 'utf-8'))
    } catch (error) {
      problems.push({ file: collection.file, entry: '(file)', field: '(file)', reason: error.message })
      continue
    }
    entries += Array.isArray(data) ? data.length : 0
    problems.push(...validateEntries(data, collection, schemaOf))
    if (collection.dir) problems.push(...misnamed(file, collection))
    if (Array.isArray(data)) loaded[collection.entity] = data
  }
  problems.push(...validateReferences(loaded.talk ?? [], loaded.conference ?? []))
  // Without a vocabulary every tag would be wrong: the file's own problem says enough.
  if (loaded.tag) problems.push(...validateTags(loaded.post ?? [], loaded.tag))
  problems.push(...validatePlaceholders(repoDir, loaded.post ?? []))
  const comments = validateComments(repoDir, schemaOf, loaded.post, loaded.character)
  problems.push(...comments.problems)
  return { problems, entries: entries + comments.entries }
}

export const format = (problem) => `${problem.file}: entry ${problem.entry}: field ${problem.field} ${problem.reason}`

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, entries } = validateRepo(path.resolve(process.argv[2] ?? '.'))
  if (problems.length) {
    console.error(`Content is not valid — ${problems.length} problem(s):`)
    for (const problem of problems) console.error(`  ${format(problem)}`)
    process.exit(1)
  }
  console.log(`Content is valid — ${entries} entries in ${[...COLLECTIONS.map((c) => c.file), COMMENTS_DIR].join(', ')}.`)
}
