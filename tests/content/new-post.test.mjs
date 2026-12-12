import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bodyOf, newPost, parseArgs, recordOf } from '../../scripts/new-post.mjs'
import { PLACEHOLDER, format, validateRepo } from '../../scripts/validate-content.mjs'
import { build } from '../../scripts/build-site.mjs'

// Story #254: one command creates the skeleton of a post, so nobody copies a neighbour.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PHOTO = path.join(REPO, 'images/blog/elfi/avatar-elfi.png')

// A small repository of its own, with valid content and no post.
function tempRepo() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    fs.writeFileSync(path.join(repo, file), typeof text === 'string' ? text : JSON.stringify(text))
  }
  write('data/talks.json', [])
  write('data/conferences.json', [])
  write('data/tags.json', [{ name: 'GenAI' }])
  write('data/characters.json', JSON.parse(fs.readFileSync(path.join(REPO, 'data/characters.json'), 'utf-8')))
  write('scripts/nav-snippet.html', fs.readFileSync(path.join(REPO, 'scripts/nav-snippet.html'), 'utf-8'))
  write('index.html', fs.readFileSync(path.join(REPO, 'index.html'), 'utf-8'))
  write('content/styles/site/01-base.css', 'body { margin: 0; }\n')
  fs.mkdirSync(path.join(repo, 'content/posts'), { recursive: true })
  return repo
}
const listed = (repo) => fs.readdirSync(repo, { recursive: true }).filter((file) => fs.statSync(path.join(repo, file)).isFile()).map((file) => file.split(path.sep).join('/')).sort()

test('#254: the arguments name slug and title; language and series have defaults', () => {
  assert.deepEqual(parseArgs(['my-post', '--title', 'My Post']), { slug: 'my-post', title: 'My Post', lang: 'en', series: 'ralf' })
  assert.deepEqual(parseArgs(['--lang', 'de', '--title', 'Mein Post', 'elfi-post', '--series', 'elfi', '--image', 'x.PNG']),
    { slug: 'elfi-post', title: 'Mein Post', lang: 'de', series: 'elfi', image: 'x.PNG' })
  assert.throws(() => parseArgs(['my-post']), /needs a slug and a title/)
  assert.throws(() => parseArgs(['My_Post', '--title', 'x']), /slug "My_Post"/)
  assert.throws(() => parseArgs(['a', '--title', 'x', '--lang', 'fr']), /language "fr"/)
  assert.throws(() => parseArgs(['a', '--title', 'x', '--series', 'bob']), /series "bob"/)
  assert.throws(() => parseArgs(['a', '--title', 'x', '--image', 'x.svg']), /neither PNG nor JPEG/)
  assert.throws(() => parseArgs(['a', 'b', '--title', 'x']), /Unknown or incomplete argument "b"/)
  assert.throws(() => parseArgs(['a', '--title']), /Unknown or incomplete argument "--title"/)
  assert.throws(() => parseArgs(['a', '--title', '--lang', 'de']), /Unknown or incomplete argument "--title"/)
  assert.throws(() => parseArgs(['a', '--title', 'x', '--title', 'y']), /--title is given twice/)
  assert.throws(() => parseArgs(['a', '--title', 'x', '--series', 'elfi']), /begins with "elfi-", not "a"/)
})

test('#254: the record carries what is known and placeholders for the rest', () => {
  const record = recordOf({ slug: 'my-post', title: 'My Post', lang: 'en', series: 'ralf', image: '/tmp/Photo.PNG' }, '2031-02-03')
  assert.equal(record.date, '2031-02-03')
  assert.equal(record.image, 'images/blog/linkedin/my-post.png')
  assert.deepEqual(record.tags, [])
  for (const field of ['description', 'imageAlt']) assert.ok(record[field].startsWith(PLACEHOLDER), field)
  assert.ok(recordOf({ slug: 'a', title: 'A', lang: 'en', series: 'ralf' }, '2031-02-03').image.startsWith(PLACEHOLDER))
  // Elfi's Corner keeps its images in a folder of its own.
  assert.equal(recordOf({ slug: 'elfi-nap', title: 'Nap', lang: 'en', series: 'elfi', image: 'nap.jpeg' }, '2031-02-03').image, 'images/blog/elfi/elfi-nap.jpeg')
  assert.match(bodyOf(), new RegExp(`<div class="article-content">\\s*<p>${PLACEHOLDER.replace(/[()]/g, '\\$&')}`))
})

test('#254 AC: new:post, fill in, build — the content is valid and git would show exactly the new files', async () => {
  const repo = tempRepo()
  try {
    const before = listed(repo)
    const files = await newPost(['my-post', '--title', 'My Post', '--image', PHOTO], repo, '2031-02-03')
    assert.deepEqual(files, ['content/posts/my-post.json', 'content/posts/my-post.html', 'images/blog/linkedin/my-post.png', 'images/blog/linkedin/thumb/my-post.jpg'])
    assert.deepEqual(listed(repo).filter((file) => !before.includes(file)), [...files].sort())

    // Unfilled, the post does not pass: every placeholder and the missing tags are named.
    const told = validateRepo(repo).problems.map(format)
    for (const field of ['description', 'imageAlt', '\\(body\\)', 'tags']) assert.ok(told.some((line) => new RegExp(`my-post.*field ${field} `).test(line)), `${field}: ${told.join('\n')}`)
    await assert.rejects(build(repo, path.join(repo, '_site')), /Content is not valid/)

    const record = path.join(repo, 'content/posts/my-post.json')
    fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(fs.readFileSync(record, 'utf-8')),
      description: 'What the post is about, in enough words to satisfy the schema.', imageAlt: 'A cat', tags: ['GenAI'] }))
    fs.writeFileSync(path.join(repo, 'content/posts/my-post.html'), '            <div class="article-content">\n                <p>Hello.</p>\n            </div>\n')
    assert.deepEqual(validateRepo(repo).problems, [])
    await build(repo, path.join(repo, '_site'))
    const page = fs.readFileSync(path.join(repo, '_site/pages/blog/my-post.html'), 'utf-8')
    assert.match(page, /<h1[^>]*>My Post<\/h1>/)
    assert.match(fs.readFileSync(path.join(repo, '_site/pages/blog.html'), 'utf-8'), /images\/blog\/linkedin\/thumb\/my-post\.jpg/)
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
})

test('#254: an existing post is not overwritten; a missing image stops before anything is written', async () => {
  const repo = tempRepo()
  try {
    await newPost(['my-post', '--title', 'My Post'], repo, '2031-02-03')
    const written = fs.readFileSync(path.join(repo, 'content/posts/my-post.json'), 'utf-8')
    await assert.rejects(newPost(['my-post', '--title', 'Other'], repo, '2031-02-03'), /Nothing written, these files exist already: content\/posts\/my-post\.json, content\/posts\/my-post\.html/)
    assert.equal(fs.readFileSync(path.join(repo, 'content/posts/my-post.json'), 'utf-8'), written)
    await assert.rejects(newPost(['other', '--title', 'Other', '--image', path.join(repo, 'none.png')], repo, '2031-02-03'), /none\.png does not exist/)
    assert.ok(!fs.existsSync(path.join(repo, 'content/posts/other.json')))

    // An image that another post uses is not overwritten, and a file that is no image leaves no trace.
    fs.mkdirSync(path.join(repo, 'images/blog/linkedin'), { recursive: true })
    fs.writeFileSync(path.join(repo, 'images/blog/linkedin/third.png'), 'taken')
    await assert.rejects(newPost(['third', '--title', 'Third', '--image', PHOTO], repo, '2031-02-03'), /exist already: images\/blog\/linkedin\/third\.png/)
    assert.equal(fs.readFileSync(path.join(repo, 'images/blog/linkedin/third.png'), 'utf-8'), 'taken')
    fs.writeFileSync(path.join(repo, 'broken.png'), 'no image')
    await assert.rejects(newPost(['fourth', '--title', 'Fourth', '--image', 'broken.png'], repo, '2031-02-03', repo), /broken\.png cannot be read/)
    assert.deepEqual(listed(repo).filter((file) => file.includes('fourth') || file.includes('third.')), ['images/blog/linkedin/third.png'])

    // A post of Elfi's Corner: the image in its folder, no thumbnail. A relative path starts where the author stands.
    fs.copyFileSync(PHOTO, path.join(repo, 'nap.png'))
    assert.deepEqual(await newPost(['elfi-nap', '--title', 'Nap', '--series', 'elfi', '--image', 'nap.png'], repo, '2031-02-03', repo),
      ['content/posts/elfi-nap.json', 'content/posts/elfi-nap.html', 'images/blog/elfi/elfi-nap.png'])
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
})
