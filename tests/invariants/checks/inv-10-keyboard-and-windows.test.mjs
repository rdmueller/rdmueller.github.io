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
  // The link is the first one, and it is a link into the page.
  assert.equal(told(`${NAV}<a href="#main">Skip</a><main id="main"></main>`), 'no skip link to <main> as its first link')
  assert.equal(told(`<a href="main">Skip</a>${NAV}<main id="main"></main>`), 'no skip link to <main> as its first link')
  // A page without the menu bar has nothing to skip.
  assert.equal(told('<main><a href="b.html">b</a></main>'), null)
})

test('#227 INV-10: a link into a new window without rel="noopener" is named', () => {
  assert.equal(told('<a href="https://example.org/a" target="_blank" rel="noopener">a</a><a href="https://example.org/b" target="_blank" rel="noreferrer noopener">b</a>'), null)
  assert.equal(told('<a href="https://example.org/a" target="_BLANK" rel="NoOpener">a</a><a href="https://example.org/b" target="_blank" rel="noreferrer">b</a><a href="c.html" target="other">c</a>'), null)
  assert.equal(told('<a href="https://example.org/x" target="_blank" rel="noopenerx">x</a>'), '1 link(s) into a new window without rel="noopener": https://example.org/x')
  assert.equal(told('<form action="https://example.org/f" target="_blank"></form>'), '1 link(s) into a new window without rel="noopener": https://example.org/f')
  assert.equal(told('<a href="https://example.org/a" target="_blank">a</a><a href="https://example.org/b" target="_blank" rel="nofollow">b</a>'),
    '2 link(s) into a new window without rel="noopener": https://example.org/a, https://example.org/b')
})
