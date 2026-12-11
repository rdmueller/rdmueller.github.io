import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import CleanCSS from 'clean-css'

// Issue #229: a generated file in the repository must not go stale.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

test('#229 AC: the minified style sheet is the one the style sheet yields', () => {
  const fresh = new CleanCSS().minify(fs.readFileSync(path.join(REPO, 'css/style.css'), 'utf-8')).styles
  assert.equal(fs.readFileSync(path.join(REPO, 'css/style.min.css'), 'utf-8'), fresh, 'css/style.min.css is stale: npm run build:css')
})
