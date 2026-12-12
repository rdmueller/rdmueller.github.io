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

const SHEET = fs.readFileSync(path.join(REPO, 'css/style.css'), 'utf-8')
/** The block of the tokens, and the style sheet without it. */
function tokensAndRules(css) {
  const start = css.indexOf(':root {')
  const end = css.indexOf('\n}', start) + 2
  return { tokens: css.slice(start, end), rules: css.slice(0, start) + css.slice(end) }
}

test('#232 AC: no hex colour outside the tokens', () => {
  const { tokens, rules } = tokensAndRules(SHEET)
  assert.match(tokens, /--color-primary: #[0-9a-f]{6};/, 'the tokens hold the colours')
  const found = rules.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((line) => /#[0-9a-fA-F]{3,8}\b/.test(line))
  assert.deepEqual(found.map((line) => line.trim()), [], 'name the colour in :root and use var(--color-…)')
})

test('#232: every width in a media query is one of the named breakpoints', () => {
  const { tokens } = tokensAndRules(SHEET)
  const named = [...tokens.matchAll(/--breakpoint-[a-z-]+: (\d+px);/g)].map((m) => m[1])
  assert.ok(named.length >= 2 && named.length <= 4, `two to four breakpoints, found ${named.length}`)
  const used = [...SHEET.matchAll(/@media[^{]*\b(?:max|min)-width:\s*(\d+px)/g)].map((m) => m[1])
  assert.ok(used.length > 0)
  assert.deepEqual([...new Set(used)].filter((width) => !named.includes(width)), [], 'a width that has no name in :root')
  assert.deepEqual(named.filter((width) => !used.includes(width)), [], 'a named breakpoint that no media query uses')
})
