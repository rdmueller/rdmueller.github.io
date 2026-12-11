import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'
import { applyComments, plan, renderSection } from '../../scripts/render-comments.mjs'

// Story #256: comments are static content, rendered into the page of their post.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const CHARACTERS = {
  elfi: { id: 'elfi', name: 'Elfi Wang', role: 'Author', avatar: 'images/blog/elfi/avatar-elfi.png' },
  ringo: { id: 'ringo', name: 'Ringo', role: 'Squirrel', avatar: 'images/blog/elfi/avatar-ringo.png' },
}
const PAGE = `<article>
            <div class="article-content"><p>Text.</p></div>

            <section class="comments-section" id="linkedwild-comments">
                <h2>LinkedWild</h2>
                <div class="comments-list" id="character-comments"></div>
            </section>

            <footer class="article-footer">
                <div class="article-tags"></div>
            </footer>
</article>
`
const COMMENTS = [
  { author: 'elfi', text: 'First.', likes: ['Ringo', 'Lala'], replies: [{ author: 'ringo', role: 'Guest', text: 'Reply.' }] },
  { author: 'ringo', text: 'Second.' },
]

test('#256 AC: a post shows the comments of its file in order, replies marked, with name, role, likes and avatar', () => {
  const $ = cheerio.load(applyComments(PAGE, COMMENTS, CHARACTERS))
  const shown = $('#character-comments .comment').map((_, el) => ({
    reply: $(el).hasClass('comment-reply'),
    author: $(el).find('.comment-author').text(),
    role: $(el).find('.comment-role').text(),
    text: $(el).find('p').text(),
    likes: $(el).find('.comment-likes').text(),
    avatar: $(el).find('img').attr('src'),
  })).get()
  assert.deepEqual(shown, [
    { reply: false, author: 'Elfi Wang', role: 'Author', text: 'First.', likes: 'Ringo, Lala liked this', avatar: '../../images/blog/elfi/avatar-elfi.png' },
    { reply: true, author: 'Ringo', role: 'Guest', text: 'Reply.', likes: '', avatar: '../../images/blog/elfi/avatar-ringo.png' },
    { reply: false, author: 'Ringo', role: 'Squirrel', text: 'Second.', likes: '', avatar: '../../images/blog/elfi/avatar-ringo.png' },
  ])
})

test('#256: a post without comments carries no comments block, and nothing else changes', () => {
  const html = applyComments(PAGE, [], CHARACTERS)
  assert.ok(!html.includes('comments-section'))
  assert.equal(html, PAGE.replace(/ +<section[\s\S]*<\/section>\n\n/, ''))
})

test('#256: rendering is repeatable, and comments return to a page that lost its block', () => {
  const once = applyComments(PAGE, COMMENTS, CHARACTERS)
  assert.equal(applyComments(once, COMMENTS, CHARACTERS), once)
  assert.equal(applyComments(applyComments(PAGE, [], CHARACTERS), COMMENTS, CHARACTERS), once)
})

test('#256: outside the comments block the page stays byte for byte', () => {
  const html = applyComments(PAGE, COMMENTS, CHARACTERS)
  const [before, rest] = PAGE.split(/ +<section/)
  assert.ok(html.startsWith(before))
  assert.ok(html.endsWith(rest.slice(rest.indexOf('<footer') - 12)))
})

test('#256: text is escaped; a blank line starts a new paragraph', () => {
  const html = renderSection([{ author: 'elfi', text: 'a <script>alert(1)</script> & "b"\n\nsecond' }], CHARACTERS)
  assert.ok(!html.includes('<script>'))
  const $ = cheerio.load(html)
  assert.deepEqual($('.comment p').map((_, p) => $(p).text()).get(), ['a <script>alert(1)</script> & "b"', 'second'])
})

test('#256: an unknown character and a page without article footer fail by name', () => {
  assert.throws(() => applyComments(PAGE, [{ author: 'nobody', text: 'x' }], CHARACTERS), /unknown character "nobody"/)
  assert.throws(() => applyComments('<p>no footer</p>', COMMENTS, CHARACTERS), /article-footer/)
})

test('#256: a comments file without a page is an error that names the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'comments-'))
  for (const sub of ['data', 'content/comments', 'pages/blog']) fs.mkdirSync(path.join(dir, sub), { recursive: true })
  fs.writeFileSync(path.join(dir, 'data/characters.json'), JSON.stringify(Object.values(CHARACTERS)))
  fs.writeFileSync(path.join(dir, 'pages/blog/a.html'), PAGE)
  fs.writeFileSync(path.join(dir, 'pages/blog/index.html'), '<p>redirect</p>')
  fs.writeFileSync(path.join(dir, 'content/comments/a.json'), JSON.stringify(COMMENTS))
  const [page, ...others] = plan(dir)
  assert.deepEqual(others, [])
  assert.equal(page.file, 'pages/blog/a.html')
  assert.notEqual(page.current, page.wanted)
  fs.writeFileSync(path.join(dir, 'content/comments/gone.json'), '[]')
  assert.throws(() => plan(dir), /content\/comments\/gone\.json: no page pages\/blog\/gone\.html/)
})

test('#256 AC: every committed page shows exactly the comments of its file', () => {
  const stale = plan(REPO).filter((page) => page.current !== page.wanted).map((page) => page.file)
  assert.deepEqual(stale, [])
})

test('#256 AC: no page loads a comments script or names the GitHub API', () => {
  for (const page of plan(REPO)) {
    assert.ok(!page.current.includes('comments.js'), page.file)
    assert.ok(!page.current.includes('api.github.com'), page.file)
  }
  assert.ok(!fs.existsSync(path.join(REPO, 'js/comments.js')))
  assert.ok(!fs.existsSync(path.join(REPO, 'data/discussions.json')))
})
