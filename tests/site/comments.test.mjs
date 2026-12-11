import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'

// Story #249: the comments of a post come from its own file, on the site as it is served.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
let server, browser, origin

before(async () => {
  server = await serve(REPO)
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
})

/** The comments a reader sees when the GitHub API does not answer. */
async function commentsOf(slug) {
  const context = await browser.newContext()
  await context.route((url) => url.origin !== origin, (route) => route.abort())
  const tab = await context.newPage()
  await tab.goto(`${origin}/pages/blog/${slug}.html`, { waitUntil: 'networkidle' })
  const comments = await tab.evaluate(() => [...document.querySelectorAll('#character-comments .comment')].map((comment) => ({
    reply: comment.classList.contains('comment-reply'),
    author: comment.querySelector('.comment-author').textContent,
    role: comment.querySelector('.comment-role').textContent,
    text: comment.querySelector('p').textContent,
    likes: comment.querySelector('.comment-likes')?.textContent ?? null,
    avatar: new URL(comment.querySelector('img').src).pathname,
    avatarLoaded: comment.querySelector('img').naturalWidth > 0,
  })))
  await context.close()
  return comments
}

const read = (file) => JSON.parse(fs.readFileSync(path.join(REPO, file), 'utf-8'))
const flat = (comments) => comments.flatMap((comment) => [{ ...comment, reply: false }, ...(comment.replies ?? []).map((reply) => ({ ...reply, reply: true }))])

test('#249 AC: with the GitHub API blocked, a post shows the comments of its file, in order, replies marked', async () => {
  const characters = Object.fromEntries(read('data/characters.json').map((character) => [character.id, character]))
  const expected = flat(read('content/comments/eichhorsts-principle.json'))
  const shown = await commentsOf('eichhorsts-principle')
  assert.equal(shown.length, expected.length)
  shown.forEach((comment, index) => {
    const source = expected[index]
    const character = characters[source.author]
    assert.deepEqual(
      { reply: comment.reply, author: comment.author, role: comment.role, text: comment.text, avatar: comment.avatar },
      { reply: source.reply, author: character.name, role: source.role ?? character.role, text: source.text, avatar: `/${character.avatar}` })
    assert.ok(comment.avatarLoaded, `${comment.avatar} does not load`)
  })
  assert.equal(shown.find((comment) => comment.author === 'Ringo').likes, '🕊️ Peter liked this')
})

test('#249: a role written on the comment wins over the role of the character', async () => {
  const shown = await commentsOf('200-line-prompt')
  const source = flat(read('content/comments/200-line-prompt.json'))
  assert.deepEqual(shown.map((comment) => comment.role), source.map((comment) => comment.role ?? read('data/characters.json').find((c) => c.id === comment.author).role))
})

test('#249: a post without a file shows no comment and breaks nothing', async () => {
  const withFile = new Set(fs.readdirSync(path.join(REPO, 'content/comments')).map((name) => name.slice(0, -5)))
  const without = fs.readdirSync(path.join(REPO, 'content/posts')).map((name) => name.slice(0, -5)).find((slug) => slug !== 'CONFLICT' && !withFile.has(slug) && fs.existsSync(path.join(REPO, 'pages/blog', `${slug}.html`)))
  assert.ok(without, 'every post has comments: pick another case')
  assert.deepEqual(await commentsOf(without), [])
})
