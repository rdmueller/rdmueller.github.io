import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { slugOf, withHeadingAnchors } from '../../scripts/site/headings.mjs'
import { builtSite } from '../lib/built.mjs'

// Issue #226: a link to a section works without JavaScript.
const article = (inner) => `<div class="article-content">${inner}</div></article>`

test('#226: h2 and h3 of an article get an id from their text and a permalink', () => {
  const html = withHeadingAnchors(article('<h2>Über Größe &amp; Maß</h2><h3>A <em>b</em></h3><h4>no</h4>'), 'de')
  assert.match(html, /<h2 id="uber-grosse-mass">Über Größe &amp; Maß<a class="heading-anchor" href="#uber-grosse-mass" aria-label="Link zu diesem Abschnitt"><\/a><\/h2>/)
  assert.match(html, /<h3 id="a-b">A <em>b<\/em><a class="heading-anchor" href="#a-b" aria-label="Link zu diesem Abschnitt"><\/a><\/h3>/)
  assert.match(html, /<h4>no<\/h4>/)
  assert.match(withHeadingAnchors(article('<h2>Why</h2>'), 'en'), /aria-label="Link to this section"/)
})

test('#226: an id the author wrote stays; no id is given twice', () => {
  const html = withHeadingAnchors(`<p id="why">x</p>${article('<h2 id="own" class="c">Own</h2><h2>Why</h2><h2>Why</h2><h2>!!!</h2>')}`, 'en')
  assert.match(html, /<h2 id="own" class="c">Own<a class="heading-anchor" href="#own"/)
  assert.deepEqual([...html.matchAll(/<h2 id="([^"]*)"/g)].map((found) => found[1]), ['own', 'why-2', 'why-3', 'section'])
})

test('#226: only the article is touched, a second run changes nothing, an unknown language is an error', () => {
  const page = `<h2>Before</h2>${article('<h2>In</h2>')}<h2>After</h2>`
  const once = withHeadingAnchors(page, 'de')
  assert.match(once, /^<h2>Before<\/h2>.*<h2>After<\/h2>$/)
  assert.equal(withHeadingAnchors(once, 'de'), once)
  assert.equal(withHeadingAnchors('<h2>No article</h2>', 'de'), '<h2>No article</h2>')
  assert.throws(() => withHeadingAnchors(page, 'fr'), /no permalink label for the language "fr"/)
  assert.equal(slugOf('  Déjà vu — 2× Straße '), 'deja-vu-2-strasse')
  // Ids of the frame and of the scripts are taken; entities are read as the browser reads them.
  assert.match(withHeadingAnchors(article('<h2>Character comments</h2><h2>Gr&ouml;&szlig;e</h2><h2>Main</h2>'), 'de'), /<h2 id="character-comments-2">.*<h2 id="grosse">.*<h2 id="main-2">/)
  assert.throws(() => withHeadingAnchors(article('<h2>a &foo; b</h2>'), 'de'), /the entity &foo;/)
  assert.throws(() => withHeadingAnchors(article('<h2 id="">a</h2>'), 'de'), /empty id/)
})

test('#226 AC: in the built site every h2 and h3 of an article carries an id, and the scripts set none', async () => {
  const site = await builtSite()
  for (const file of ['pages/manifesto.html', 'pages/blog/code-is-worthless.html']) {
    const html = fs.readFileSync(path.join(site, file), 'utf-8')
    // The headings of the article: all between its opening and the block that follows it (comments, footer).
    const from = html.indexOf('article-content')
    const article = html.slice(from, html.search(/<section class="comments-section|<footer|<\/article>/))
    const headings = [...article.matchAll(/<h[23]\b([^>]*)>([\s\S]*?)<\/h[23]>/g)]
    assert.ok(headings.length > 0, file)
    assert.deepEqual(headings.filter((found) => !/\sid="[^"]+"/.test(found[1]) || !found[2].includes('class="heading-anchor"')).map((found) => found[0]), [], file)
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((found) => found[1])
    assert.equal(new Set(ids).size, ids.length, `${file}: an id twice`)
  }
  const script = fs.readFileSync(path.join(site, 'js/main.js'), 'utf-8')
  assert.doesNotMatch(script, /heading-anchor|scrollTo|preventDefault\(\);\s*const target/)
})
