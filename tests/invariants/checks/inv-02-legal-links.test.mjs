import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePage } from '../../lib/site.mjs'
import inv02 from './inv-02-legal-links.mjs'

const footer = (prefix) =>
  `<footer><a href="${prefix}impressum.html">Impressum</a><a href="${prefix}datenschutz.html">Datenschutz</a></footer>`

test('INV-02: a page with both links passes, at any depth', () => {
  assert.equal(inv02.check(parsePage('pages/blog.html', footer(''))), null)
  assert.equal(inv02.check(parsePage('pages/blog/a.html', footer('../'))), null)
  assert.equal(inv02.check(parsePage('index.html', footer('pages/'))), null)
})

test('INV-02: a page without the links is named with what is missing', () => {
  const page = parsePage('pages/blog/a.html', '<footer><p>Ralf D. Müller | Software Architect</p></footer>')
  assert.equal(inv02.check(page), 'no link to Impressum and Datenschutz')
})

test('INV-02: one missing link is enough to fail', () => {
  const page = parsePage('pages/a.html', '<a href="impressum.html">Impressum</a>')
  assert.equal(inv02.check(page), 'no link to Datenschutz')
})

test('INV-02: a link that resolves elsewhere does not count', () => {
  const page = parsePage('pages/blog/a.html', footer(''))
  assert.equal(inv02.check(page), 'no link to Impressum and Datenschutz')
})

test('INV-02: does not apply to redirect stubs', () => {
  const stub = parsePage('pages/blog/index.html', '<meta http-equiv="refresh" content="0; url=/pages/blog.html">')
  assert.equal(inv02.appliesTo(stub), false)
})
