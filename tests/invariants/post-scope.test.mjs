import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { outsidePostScope } from './post-scope.mjs'
import { NOT_SERVED } from '../../scripts/site/files.mjs'

// Story #255: the rules lie where an agent reads them, and a post travels alone.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf-8')

test('#255 AC: what new:post writes lies within the scope of a post', () => {
  assert.deepEqual(outsidePostScope(['content/posts/my-post.json', 'content/posts/my-post.html', 'content/posts/my-post.css',
    'images/blog/linkedin/my-post.png', 'images/blog/linkedin/thumb/my-post.jpg', 'images/blog/elfi/elfi-nap.png',
    'content/comments/my-post.json', 'data/tags.json', 'pages/elfi.html']), [])
})

test('#255: a change to the machinery or to another page does not travel with a post', () => {
  const outside = ['scripts/build-site.mjs', 'js/main.js', 'css/style.css', 'index.html', 'pages/talks.html', 'data/talks.json',
    'content/styles/profile.css', 'content/schemas/post.schema.json', 'content/posts/deep/x.json', '.github/workflows/check.yml', 'package.json']
  assert.deepEqual(outsidePostScope(['content/posts/a.json', ...outside]), outside)
})

test('#255: CLAUDE.md fits one screen, names the commands that exist, and is not served', () => {
  const rules = read('CLAUDE.md')
  assert.ok(rules.split('\n').length <= 45, 'CLAUDE.md is longer than one screen')
  const scripts = JSON.parse(read('package.json')).scripts
  for (const [, name] of [...rules.matchAll(/npm run ([a-z:]+)/g), ...read('.claude/skills/add-post/SKILL.md').matchAll(/npm run ([a-z:]+)/g)]) {
    assert.ok(Object.hasOwn(scripts, name), `npm run ${name} does not exist`)
  }
  for (const [, file] of rules.matchAll(/`((?:scripts|data|docs|tests|content|pages)\/[^`<>… ]+)`/g)) {
    assert.ok(fs.existsSync(path.join(REPO, file)), `${file} does not exist`)
  }
  assert.ok(NOT_SERVED.has('CLAUDE.md'))
})
