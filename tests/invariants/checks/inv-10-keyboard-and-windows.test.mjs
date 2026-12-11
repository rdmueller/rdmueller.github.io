import { test } from 'node:test'
import assert from 'node:assert/strict'
import check from './inv-10-keyboard-and-windows.mjs'
import { parsePage } from '../../lib/site.mjs'

// Issue #227: skip link and rel="noopener".
const told = (body) => check.check(parsePage('pages/a.html', `<html><body>${body}</body></html>`))
const NAV = '<nav class="navbar"><a href="../index.html">Home</a></nav>'

test('#227 INV-10: a page with the menu bar needs a skip link to its <main> as first link', () => {
  assert.equal(told(`<a class="skip-link" href="#main">Skip</a>${NAV}<main id="main"></main>`), null)
  assert.equal(told(`${NAV}<main id="main"></main>`), 'no skip link to <main> as its first link')
  assert.equal(told(`<a href="#main">Skip</a>${NAV}<main></main>`), 'no skip link to <main> as its first link')
  assert.equal(told(`<a href="#other">Skip</a>${NAV}<main id="main"></main><p id="other"></p>`), 'no skip link to <main> as its first link')
  // A page without the menu bar has nothing to skip.
  assert.equal(told('<main><a href="b.html">b</a></main>'), null)
})

test('#227 INV-10: a link into a new window without rel="noopener" is named', () => {
  assert.equal(told('<a href="https://example.org/a" target="_blank" rel="noopener">a</a><a href="https://example.org/b" target="_blank" rel="noreferrer noopener">b</a>'), null)
  assert.equal(told('<a href="https://example.org/a" target="_blank">a</a><a href="https://example.org/b" target="_blank" rel="nofollow">b</a>'),
    '2 link(s) into a new window without rel="noopener": https://example.org/a, https://example.org/b')
})
