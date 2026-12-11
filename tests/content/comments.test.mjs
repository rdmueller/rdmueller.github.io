import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as cheerio from 'cheerio'
import { renderSection } from '../../scripts/site/comments.mjs'

// Story #256: comments are static content, rendered into the page of their post.

const CHARACTERS = {
  elfi: { id: 'elfi', name: 'Elfi Wang', role: 'Author', avatar: 'images/blog/elfi/avatar-elfi.png' },
  ringo: { id: 'ringo', name: 'Ringo', role: 'Squirrel', avatar: 'images/blog/elfi/avatar-ringo.png' },
}
const COMMENTS = [
  { author: 'elfi', text: 'First.', likes: ['Ringo', 'Lala'], replies: [{ author: 'ringo', role: 'Guest', text: 'Reply.' }] },
  { author: 'ringo', text: 'Second.' },
]

test('#256 AC: a post shows the comments of its file in order, replies marked, with name, role, likes and avatar', () => {
  const $ = cheerio.load(renderSection(COMMENTS, CHARACTERS))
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

test('#256: text is escaped; a blank line starts a new paragraph', () => {
  const html = renderSection([{ author: 'elfi', text: 'a <script>alert(1)</script> & "b"\n\nsecond' }], CHARACTERS)
  assert.ok(!html.includes('<script>'))
  const $ = cheerio.load(html)
  assert.deepEqual($('.comment p').map((_, p) => $(p).text()).get(), ['a <script>alert(1)</script> & "b"', 'second'])
})

test('#256: name, role, avatar and likes are escaped like the text', () => {
  const hostile = { evil: { id: 'evil', name: 'A & <b>B</b>', role: 'R "q" <i>', avatar: 'x.png" onerror="alert(1)' } }
  const html = renderSection([{ author: 'evil', text: 'Fish & chips', likes: ['<u>L</u> & "M"'] }], hostile)
  assert.ok(html.includes('<strong class="comment-author">A &amp; &lt;b&gt;B&lt;/b&gt;</strong>'))
  assert.ok(html.includes('<span class="comment-role">R &quot;q&quot; &lt;i&gt;</span>'))
  assert.ok(html.includes('src="../../x.png&quot; onerror=&quot;alert(1)"'))
  assert.ok(html.includes('<p>Fish &amp; chips</p>'))
  assert.ok(html.includes('&lt;u&gt;L&lt;/u&gt; &amp; &quot;M&quot; liked this'))
  assert.ok(!/onerror="/.test(html))
})

test('#256: a single line break stays a line break; name and role are separate words', () => {
  const html = renderSection([{ author: 'elfi', text: 'one\ntwo' }], CHARACTERS)
  assert.ok(html.includes('<p>one<br>two</p>'))
  assert.equal(cheerio.load(html)('.comment-header').text(), 'Elfi Wang Author')
})

test('#256: the block has the heading and a decorative avatar with fixed size', () => {
  const html = renderSection(COMMENTS.slice(1), CHARACTERS, '  ')
  assert.equal(html, `  <section class="comments-section" id="linkedwild-comments">
      <h2>LinkedWild</h2>
      <div class="comments-list" id="character-comments">
          <div class="comment">
              <div class="comment-avatar"><img src="../../images/blog/elfi/avatar-ringo.png" alt="" width="40" height="40" loading="lazy"></div>
              <div class="comment-body">
                  <div class="comment-header"><strong class="comment-author">Ringo</strong> <span class="comment-role">Squirrel</span></div>
                  <p>Second.</p>
              </div>
          </div>
      </div>
  </section>`)
})

test('#256: a character id is no property of Object: "constructor" is unknown', () => {
  assert.throws(() => renderSection([{ author: 'constructor', text: 'x' }], CHARACTERS), /unknown character "constructor"/)
})

test('#256: an unknown character fails by name; a post without comments has no block', () => {
  assert.throws(() => renderSection([{ author: 'nobody', text: 'x' }], CHARACTERS), /unknown character "nobody"/)
  assert.equal(renderSection([], CHARACTERS), '')
  assert.equal(renderSection(undefined, CHARACTERS), '')
})
