import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveLocal, globToRegExp, parsePage } from './site.mjs'

test('resolveLocal resolves relative references against the page', () => {
  assert.equal(resolveLocal('pages/blog/a.html', '../impressum.html'), 'pages/impressum.html')
  assert.equal(resolveLocal('pages/blog/a.html', '../../index.html#about'), 'index.html')
  assert.equal(resolveLocal('index.html', 'pages/talks.html?x=1'), 'pages/talks.html')
  assert.equal(resolveLocal('pages/blog/index.html', '/pages/blog.html'), 'pages/blog.html')
  assert.equal(resolveLocal('pages/a.html', '../dark-factory/'), 'dark-factory/index.html')
})

test('resolveLocal ignores what does not point into the site', () => {
  assert.equal(resolveLocal('index.html', 'https://example.org/x.html'), null)
  assert.equal(resolveLocal('index.html', '//gc.zgo.at/count.js'), null)
  assert.equal(resolveLocal('index.html', 'mailto:a@example.org'), null)
  assert.equal(resolveLocal('index.html', '#contact'), null)
  assert.equal(resolveLocal('index.html', ''), null)
})

test('globToRegExp: * stays within a directory, ** crosses them', () => {
  assert.ok(globToRegExp('pages/*.html').test('pages/blog.html'))
  assert.ok(!globToRegExp('pages/*.html').test('pages/blog/a.html'))
  assert.ok(globToRegExp('pages/**').test('pages/blog/a.html'))
  assert.ok(globToRegExp('**').test('index.html'))
  assert.ok(!globToRegExp('index.html').test('indexxhtml'))
})

test('parsePage recognises a redirect stub', () => {
  assert.equal(parsePage('a.html', '<meta http-equiv="refresh" content="0; url=/b.html">').isRedirect, true)
  assert.equal(parsePage('a.html', '<p>text</p>').isRedirect, false)
})
