import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { outsidePostScope } from './post-scope.mjs'
import { filesOf, imagesOf } from '../../scripts/new-post.mjs'
import { parseNameStatus } from '../golden/scope.mjs'
import { NOT_SERVED } from '../../scripts/site/files.mjs'

// Story #255: the rules lie where an agent reads them, and a post travels alone.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf-8')

test('#255 AC: what new:post writes lies within the scope of a post', () => {
  const added = (paths) => paths.map((file) => ({ status: 'A', path: file }))
  for (const given of [{ slug: 'my-post', title: 'T', lang: 'en', series: 'ralf', image: 'x.JPEG' }, { slug: 'elfi-nap', title: 'T', lang: 'en', series: 'elfi', image: 'x.png' }]) {
    const written = [...filesOf(given, '2031-02-03').map(({ file }) => file), ...Object.values(imagesOf(given))]
    assert.deepEqual(outsidePostScope(added(written)), [], given.slug)
  }
  assert.deepEqual(outsidePostScope([...added(['content/posts/my-post.css', 'content/comments/my-post.json', 'images/blog/drawing-robot/step.webp']),
    { status: 'M', path: 'data/tags.json' }, { status: 'M', path: 'pages/elfi.html' }]), [])
})

test('#255: a change to the machinery or to another page does not travel with a post', () => {
  const outside = ['scripts/build-site.mjs', 'js/main.js', 'content/styles/site/01-tokens.css', 'index.html', 'pages/talks.html', 'data/talks.json',
    'content/styles/profile.css', 'content/schemas/post.schema.json', 'content/posts/deep/x.json', '.github/workflows/check.yml', 'package.json']
  outside.push('images/x.html', 'images/blog/x.js', 'images/blog/drawing.svg', 'images/ralf-mueller.jpg', 'Images/blog/a.png')
  assert.deepEqual(outsidePostScope([{ status: 'A', path: 'content/posts/a.json' }, ...outside.map((file) => ({ status: 'M', path: file }))]), outside)
  // A post adds: a deletion is not a post's, and a rename counts with both of its paths.
  assert.deepEqual(outsidePostScope(parseNameStatus('D\tcontent/posts/old.json\nR100\tscripts/a.mjs\tcontent/posts/b.html\nA\tcontent/posts/c.json\n')),
    ['content/posts/old.json (deleted)', 'scripts/a.mjs'])
})

test('#255: CLAUDE.md fits one screen, names the commands that exist, and is not served', () => {
  const rules = read('CLAUDE.md')
  assert.ok(rules.split('\n').length <= 45, 'CLAUDE.md is longer than one screen')
  const scripts = JSON.parse(read('package.json')).scripts
  for (const [, name] of [...rules.matchAll(/npm run ([a-z:]+)/g), ...read('.claude/skills/add-post/SKILL.md').matchAll(/npm run ([a-z:]+)/g)]) {
    assert.ok(Object.hasOwn(scripts, name), `npm run ${name} does not exist`)
  }
  for (const [, file] of [...rules.matchAll(/`((?:scripts|data|docs|tests|content|pages)\/[^`<>… ]+)`/g), ...read('.claude/skills/add-post/SKILL.md').matchAll(/`((?:scripts|data|docs|tests|pages)\/[^`<>… ]+)`/g)]) {
    assert.ok(fs.existsSync(path.join(REPO, file)), `${file} does not exist`)
  }
  assert.ok(NOT_SERVED.has('CLAUDE.md'))
})

test('#231 AC: the README names commands and files that exist, shows how to add a post, and is not served', () => {
  const readme = read('README.md')
  const scripts = JSON.parse(read('package.json')).scripts
  for (const [, name] of readme.matchAll(/npm run ([a-z:]+)/g)) assert.ok(Object.hasOwn(scripts, name), `npm run ${name} does not exist`)
  // Every path in backticks exists; the example post and the folder the build writes are the exceptions.
  const EXAMPLE = new Set(['content/posts/my-slug.json', 'content/posts/my-slug.html', 'blog/elfi-my-slug.html'])
  // What the build writes is not in the repository.
  const BUILT = new Set(['_site/', 'pages/blog.html', 'pages/blog/', 'build/docs/', 'css/style.min.css'])
  const named = [...readme.matchAll(/`((?:\.?[\w-]+\/)+[^`<>… ]*|[\w.-]+\.(?:md|html|json|txt))`/g)].map((found) => found[1])
  assert.ok(named.length > 15, `only ${named.length} paths found in the README`)
  for (const file of named) {
    if (!EXAMPLE.has(file) && !BUILT.has(file)) assert.ok(fs.existsSync(path.join(REPO, file)), `${file} does not exist`)
  }
  for (const step of ['npm run new:post', 'TODO(new:post)', 'article-content', 'npx playwright install chromium', 'npm test && npm run validate && npm run check']) assert.ok(readme.includes(step), step)
  assert.ok(NOT_SERVED.has('README.md'))
})
