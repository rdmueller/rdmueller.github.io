import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { resolveLocal, globToRegExp, parsePage, listFiles, listPages } from './site.mjs'

test('resolveLocal resolves relative references against the page', () => {
  assert.equal(resolveLocal('pages/blog/a.html', '../impressum.html'), 'pages/impressum.html')
  assert.equal(resolveLocal('pages/blog/a.html', '../../index.html#about'), 'index.html')
  assert.equal(resolveLocal('index.html', 'pages/talks.html?x=1'), 'pages/talks.html')
  assert.equal(resolveLocal('pages/blog/index.html', '/pages/blog.html'), 'pages/blog.html')
  assert.equal(resolveLocal('pages/a.html', '../dark-factory/'), 'dark-factory/index.html')
  assert.equal(resolveLocal('pages/a.html', 'my%20file.html'), 'pages/my file.html')
})

test('resolveLocal ignores what does not point into the site', () => {
  assert.equal(resolveLocal('index.html', 'https://example.org/x.html'), null)
  assert.equal(resolveLocal('index.html', '//gc.zgo.at/count.js'), null)
  assert.equal(resolveLocal('index.html', 'mailto:a@example.org'), null)
  assert.equal(resolveLocal('index.html', 'javascript:void(0)'), null)
  assert.equal(resolveLocal('index.html', 'data:text/plain,x'), null)
  assert.equal(resolveLocal('index.html', '#contact'), null)
  assert.equal(resolveLocal('index.html', ''), null)
})

test('resolveLocal survives a malformed escape', () => {
  assert.equal(resolveLocal('pages/a.html', '100%.html'), 'pages/100%.html')
})

test('globToRegExp: * stays within a directory, ** crosses them', () => {
  assert.ok(globToRegExp('pages/*.html').test('pages/blog.html'))
  assert.ok(!globToRegExp('pages/*.html').test('pages/blog/a.html'))
  assert.ok(globToRegExp('pages/**').test('pages/blog/a.html'))
  assert.ok(globToRegExp('**').test('index.html'))
  assert.ok(!globToRegExp('index.html').test('indexxhtml'))
})

test('globToRegExp: **/ also matches no directory, as in .gitignore', () => {
  assert.ok(globToRegExp('**/x.html').test('x.html'))
  assert.ok(globToRegExp('**/x.html').test('a/b/x.html'))
  assert.ok(globToRegExp('pages/**/*.html').test('pages/a.html'))
  assert.ok(globToRegExp('pages/**/*.html').test('pages/blog/a.html'))
  assert.ok(!globToRegExp('pages/**/*.html').test('index.html'))
})

test('globToRegExp: ? is a literal character', () => {
  assert.ok(globToRegExp('pages/a?.html').test('pages/a?.html'))
  assert.ok(!globToRegExp('pages/a?.html').test('pages/a.html'))
})

test('globToRegExp: a pattern of many stars does not explode', () => {
  const started = Date.now()
  assert.equal(globToRegExp(`a${'*'.repeat(30)}b`).test(`a${'x'.repeat(40)}`), false)
  assert.equal(globToRegExp(`a${'*/'.repeat(20)}b`).test(`a${'x/'.repeat(30)}`), false)
  assert.ok(Date.now() - started < 1000)
})

test('parsePage recognises a redirect stub', () => {
  assert.equal(parsePage('a.html', '<meta http-equiv="refresh" content="0; url=/b.html">').isRedirect, true)
  assert.equal(parsePage('a.html', '<p>text</p>').isRedirect, false)
})

test('listFiles skips tooling, build output and dot entries at any depth', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'))
  const files = ['index.html', 'pages/a.html', 'text/a.txt', 'node_modules/x/y.html', 'scripts/nav.html',
    'tests/t.html', '_site/index.html', '.tmp/base/index.html', '.nojekyll', 'pages/node_modules/z.html']
  for (const file of files) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), 'x')
  }
  assert.deepEqual(listFiles(root), ['index.html', 'pages/a.html', 'text/a.txt'])
  assert.deepEqual(listPages(root), ['index.html', 'pages/a.html'])
  fs.rmSync(root, { recursive: true })
})

test('#246: content/ is the source at the root, and part of the site further down', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'))
  for (const file of ['index.html', 'content/schemas/post.schema.json', 'content/posts/a.html', 'pages/content/b.html']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), '<html></html>')
  }
  assert.deepEqual(listPages(root).sort(), ['index.html', 'pages/content/b.html'])
  fs.rmSync(root, { recursive: true })
})
