import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
import { REPO, builtSite } from '../lib/built.mjs'

// Story #256: a reader sees the comments of a post without JavaScript, and the browser asks no other host.
let server, browser, origin

before(async () => {
  server = await serve(await builtSite())
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.close()
})

/** What a reader without JavaScript sees under the post, and every URL the browser asked for. */
async function visit(slug) {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const asked = []
  await context.route('**/*', (route) => {
    asked.push(route.request().url())
    return new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  })
  const tab = await context.newPage()
  await tab.goto(`${origin}/pages/blog/${slug}.html`, { waitUntil: 'load' })
  await tab.locator('.comments-section').scrollIntoViewIfNeeded().catch(() => {})
  await tab.waitForLoadState('networkidle')
  const comments = await tab.locator('#character-comments .comment').evaluateAll((all) => all.map((comment) => ({
    reply: comment.classList.contains('comment-reply'),
    author: comment.querySelector('.comment-author').textContent,
    role: comment.querySelector('.comment-role').textContent,
    text: [...comment.querySelectorAll('p')].map((p) => p.textContent).join('\n\n'),
    visible: comment.getBoundingClientRect().height > 0,
    // The build may serve a lighter variant of the avatar (v/<original>.<width>.webp): the original names the character.
    avatar: new URL(comment.querySelector('img').src).pathname.replace(/^\/v\/(.*)\.\d+\.webp$/, '/$1'),
    avatarLoaded: comment.querySelector('img').complete && comment.querySelector('img').naturalWidth > 0,
  })))
  const sections = await tab.locator('.comments-section').count()
  await context.close()
  return { comments, sections, asked }
}

const read = (file) => JSON.parse(fs.readFileSync(path.join(REPO, file), 'utf-8'))
const flat = (comments) => comments.flatMap((comment) => [{ ...comment, reply: false }, ...(comment.replies ?? []).map((reply) => ({ ...reply, reply: true }))])

function expected(slug) {
  const characters = Object.fromEntries(read('data/characters.json').map((character) => [character.id, character]))
  return flat(read(`content/comments/${slug}.json`)).map((comment) => {
    const character = characters[comment.author]
    return {
      reply: comment.reply,
      author: character.name,
      role: comment.role ?? character.role,
      text: comment.text,
      visible: true,
      avatar: `/${character.avatar}`,
      avatarLoaded: true,
    }
  })
}

// eichhorsts-principle: owner and replies; silent-substitution: came from Discussions only, two paragraphs.
for (const slug of ['eichhorsts-principle', 'silent-substitution']) {
  test(`#256 AC: without JavaScript ${slug} shows the comments of its file, in order, replies marked, avatars loaded`, async () => {
    const { comments } = await visit(slug)
    assert.deepEqual(comments, expected(slug))
  })
}

// With JavaScript on, INV-03 (npm run check:hosts) watches every page for foreign hosts.
test('#256 AC: the browser asks only this site, and for no comments file or script', async () => {
  const { asked } = await visit('eichhorsts-principle')
  assert.ok(asked.length > 0)
  for (const url of asked) {
    assert.equal(new URL(url).origin, origin, url)
    assert.ok(!/content\/comments|comments\.js|discussions/.test(url), url)
  }
})

test('#256: a post without comments file shows no comments block', async () => {
  const slug = fs.readdirSync(path.join(REPO, 'content/posts'))
    .filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
    .find((name) => !fs.existsSync(path.join(REPO, `content/comments/${name}.json`)))
  if (!slug) return // every post has comments: nothing to show
  const { comments, sections } = await visit(slug)
  assert.equal(sections, 0)
  assert.deepEqual(comments, [])
})
