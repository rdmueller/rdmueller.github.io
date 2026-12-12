import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { REPO, builtSite } from '../lib/built.mjs'
import { loadSheetParts, joinSheet, minifySheet, renderSheet, assertWholeParts, SHEET_DIR, SHEET_FILE } from '../../scripts/site/stylesheet.mjs'

// Issue #232: the style sheet of the site lies in parts; the build joins and minifies them.
const SHEET = joinSheet(loadSheetParts(REPO))

function repoWith(parts) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'))
  fs.mkdirSync(path.join(repo, SHEET_DIR), { recursive: true })
  for (const [name, css] of Object.entries(parts)) fs.writeFileSync(path.join(repo, SHEET_DIR, name), css)
  return repo
}

test('#232 AC: the built site holds the style sheet: the parts in the order of their names, minified', async () => {
  const site = await builtSite()
  assert.equal(fs.readFileSync(path.join(site, SHEET_FILE), 'utf-8'), minifySheet(SHEET))
  assert.ok(!fs.existsSync(path.join(site, 'content')), 'the parts are sources: not served')
})

test('#232: the repository holds the parts only, no joined or minified style sheet', () => {
  assert.ok(!fs.existsSync(path.join(REPO, 'css')), 'css/ is written by the build')
})

test('#232: the parts are joined in the order of their names; a later part wins', () => {
  const repo = repoWith({ '02-b.css': '.a { color: blue; }\n', '01-a.css': '.a { color: red; }\n', 'notes.txt': 'x' })
  assert.deepEqual(loadSheetParts(repo).map((part) => part.name), ['01-a.css', '02-b.css'])
  assert.deepEqual(renderSheet(repo), { file: 'css/style.min.css', html: '.a{color:red}.a{color:#00f}' })
  fs.rmSync(repo, { recursive: true })
})

test('#232: a part without a number, a folder without parts and a broken rule stop the build', () => {
  const unnumbered = repoWith({ '01-a.css': 'a{}', 'extra.css': 'b{}' })
  assert.throws(() => loadSheetParts(unnumbered), /extra\.css — a part is named NN-name\.css/)
  const empty = repoWith({})
  assert.throws(() => loadSheetParts(empty), /holds no style sheet/)
  assert.throws(() => loadSheetParts(path.join(empty, 'nowhere')), /holds no style sheet/)
  assert.throws(() => minifySheet('@import url(other.css);'), /content\/styles\/site: /)
  for (const repo of [unnumbered, empty]) fs.rmSync(repo, { recursive: true })
})

test('#232: a part that leaves a block open, or closes one of another part, is named', () => {
  const open = repoWith({ '01-a.css': '@media (max-width: 1px) {\n.a { color: red; }\n', '02-b.css': '.b { content: "{"; } /* } */\n' })
  assert.throws(() => renderSheet(open), /content\/styles\/site\/01-a\.css: 1 brace\(s\) not closed$/)
  assert.throws(() => assertWholeParts([{ name: '03-c.css', css: '.c { color: red; } }\n' }]), /03-c\.css: 1 brace\(s\) closed but never opened/)
  assert.doesNotThrow(() => assertWholeParts(loadSheetParts(REPO)))
  fs.rmSync(open, { recursive: true })
})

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
