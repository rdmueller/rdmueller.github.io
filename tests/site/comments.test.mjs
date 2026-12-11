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
  const errors = []
  tab.on('pageerror', (error) => errors.push(error.message))
  // The script asks for the post's file last: once that is answered, it has done its work.
  const asked = tab.waitForResponse((response) => response.url().endsWith(`/content/comments/${slug}.json`))
  await tab.goto(`${origin}/pages/blog/${slug}.html`, { waitUntil: 'load' })
  const status = (await asked).status()
  await tab.waitForLoadState('networkidle')
  assert.deepEqual(errors, [])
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
  return { comments, status }
}

const read = (file) => JSON.parse(fs.readFileSync(path.join(REPO, file), 'utf-8'))
const flat = (comments) => comments.flatMap((comment) => [{ ...comment, reply: false }, ...(comment.replies ?? []).map((reply) => ({ ...reply, reply: true }))])

test('#249 AC: with the GitHub API blocked, a post shows the comments of its file, in order, replies marked', async () => {
  const characters = Object.fromEntries(read('data/characters.json').map((character) => [character.id, character]))
  const expected = flat(read('content/comments/eichhorsts-principle.json'))
  const { comments: shown } = await commentsOf('eichhorsts-principle')
  assert.equal(shown.length, expected.length)
  shown.forEach((comment, index) => {
    const source = expected[index]
    const character = characters[source.author]
    assert.deepEqual(
      { reply: comment.reply, author: comment.author, role: comment.role, text: comment.text, avatar: comment.avatar },
      { reply: source.reply, author: character.name, role: source.role ?? character.role, text: source.text, avatar: `/${character.avatar}` })
    assert.ok(comment.avatarLoaded, `${comment.avatar} does not load`)
  })
  const liked = expected.findIndex((comment) => comment.likes?.length)
  assert.equal(shown[liked].likes, `${expected[liked].likes.join(', ')} liked this`)
})

test('#249: a role written on the comment wins over the role of the character', async () => {
  const { comments: shown } = await commentsOf('200-line-prompt')
  const source = flat(read('content/comments/200-line-prompt.json'))
  assert.deepEqual(shown.map((comment) => comment.role), source.map((comment) => comment.role ?? read('data/characters.json').find((c) => c.id === comment.author).role))
})

test('#249: a post without a file shows no comment and breaks nothing', async () => {
  const slugsIn = (folder) => fs.readdirSync(path.join(REPO, folder)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
  const withFile = new Set(slugsIn('content/comments'))
  const without = slugsIn('content/posts').find((slug) => !withFile.has(slug))
  assert.ok(without, 'every post has comments: pick another case')
  assert.deepEqual(await commentsOf(without), { comments: [], status: 404 })
})
