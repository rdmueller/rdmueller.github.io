import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Story #239 — the runner, end to end, on a copy so the real baselines stay untouched.

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const LINKS = '<footer><a href="impressum.html">Impressum</a><a href="datenschutz.html">Datenschutz</a></footer>'

function sandbox(baseline) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invariants-'))
  fs.cpSync(path.join(REPO, 'tests'), path.join(dir, 'tests'), { recursive: true })
  fs.cpSync(path.join(REPO, 'scripts/site'), path.join(dir, 'scripts/site'), { recursive: true }) // what the site is
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'))
  fs.mkdirSync(path.join(dir, 'site', 'pages'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'site', 'pages', 'good.html'), LINKS)
  fs.writeFileSync(path.join(dir, 'site', 'pages', 'bad.html'), '<p>no links</p>')
  // The runner is tested with one invariant: the others leave the sandbox.
  for (const sub of ['checks', 'baseline']) {
    const folder = path.join(dir, 'tests/invariants', sub)
    for (const name of fs.readdirSync(folder)) if (!/^inv-02/i.test(name)) fs.rmSync(path.join(folder, name))
  }
  const file = path.join(dir, 'tests/invariants/baseline/INV-02.json')
  if (baseline === null) fs.rmSync(file)
  else fs.writeFileSync(file, JSON.stringify(baseline))
  const run = (...args) => spawnSync('node', ['tests/invariants/run.mjs', ...args], { cwd: dir, encoding: 'utf-8' })
  return { dir, file, run, read: () => JSON.parse(fs.readFileSync(file, 'utf-8')) }
}

test('#239 AC1: a new violation fails and names INV-02 and the page', () => {
  const box = sandbox([])
  const result = box.run('site')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /INV-02 FAILED/)
  assert.match(result.stdout, /pages\/bad\.html: no link to Impressum and Datenschutz/)
  assert.match(result.stdout, /How to fix/)
})

test('#239: a known violation passes', () => {
  assert.equal(sandbox(['pages/bad.html']).run('site').status, 0)
})

test('#239 AC2: a fixed page still in the baseline fails until it is pruned', () => {
  const box = sandbox(['pages/bad.html', 'pages/good.html'])
  const result = box.run('site')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /Remove them from the baseline/)
  assert.equal(box.run('site', '--prune').status, 0)
  assert.deepEqual(box.read(), ['pages/bad.html'])
})

test('#239: --init creates a first baseline and refuses to replace one', () => {
  const box = sandbox(null)
  assert.equal(box.run('site').status, 1)
  assert.equal(box.run('site', '--init', 'INV-02').status, 0)
  assert.deepEqual(box.read(), ['pages/bad.html'])
  assert.equal(box.run('site', '--init', 'INV-02').status, 1)
})

test('#239: wrong arguments are errors, not silence', () => {
  const box = sandbox(['pages/bad.html'])
  assert.equal(box.run('site', '--prunee').status, 2)
  assert.equal(box.run('site', '--init').status, 2)
  assert.equal(box.run('site', '--init', 'INV-99').status, 2)
})

test('#239: an empty directory is an error and never prunes the baseline', () => {
  const box = sandbox(['pages/bad.html'])
  fs.mkdirSync(path.join(box.dir, 'empty'))
  assert.equal(box.run('empty', '--prune').status, 2)
  assert.deepEqual(box.read(), ['pages/bad.html'])
})

test('#239: a baseline that is not a list of pages is an error', () => {
  assert.equal(sandbox({ pages: [] }).run('site').status, 2)
})

test('#239: a baseline that grew compared with the base revision fails', () => {
  const box = sandbox(['pages/bad.html'])
  const base = path.join(box.dir, 'base', 'tests/invariants/baseline')
  fs.mkdirSync(base, { recursive: true })
  fs.writeFileSync(path.join(base, 'INV-02.json'), '[]')
  const result = box.run('site', '--baseline-may-not-grow', 'base')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /baseline grew by 1 page/)

  fs.writeFileSync(path.join(base, 'INV-02.json'), '["pages/bad.html"]')
  assert.equal(box.run('site', '--baseline-may-not-grow', 'base').status, 0)
  fs.rmSync(path.join(base, 'INV-02.json'))
  assert.equal(box.run('site', '--baseline-may-not-grow', 'base').status, 0, 'new invariant: no baseline in the base')
})

test('#242: a check that cannot measure fails alone, the others still report', () => {
  const box = sandbox(['pages/bad.html'])
  fs.writeFileSync(path.join(box.dir, 'tests/invariants/checks/inv-99-broken.mjs'),
    "export default { id: 'INV-99', title: 'x', prepare() { throw new Error('no browser') }, check() { return null } }")
  fs.writeFileSync(path.join(box.dir, 'tests/invariants/baseline/INV-99.json'), '[]')
  const result = box.run('site')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /INV-02 ok/)
  assert.match(result.stdout, /INV-99 FAILED — the pages could not be measured: no browser/)
})

test('#241, #242: a check gets the site, and prepare runs before it judges', () => {
  const box = sandbox(['pages/bad.html'])
  fs.writeFileSync(path.join(box.dir, 'tests/invariants/checks/inv-98-probe.mjs'),
    `export default { id: 'INV-98', title: 'x',
       async prepare(siteDir, pages) { this.count = pages.length },
       check(page, site) { return site.has('pages/good.html') && site.anchorsOf(page.path) && this.count === 2 ? null : 'probe failed' } }`)
  fs.writeFileSync(path.join(box.dir, 'tests/invariants/baseline/INV-98.json'), '[]')
  const result = box.run('site')
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /INV-98 ok/)
})
