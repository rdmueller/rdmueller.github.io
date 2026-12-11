import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ratchet, violationsOf, report } from './ratchet.mjs'

// Story #239 — acceptance criteria of the ratchet.

test('#239: a known violation is tolerated', () => {
  assert.deepEqual(ratchet(['a.html'], ['a.html']), { added: [], fixed: [], ok: true })
})

test('#239: a new violation fails', () => {
  const result = ratchet(['a.html', 'b.html'], ['a.html'])
  assert.equal(result.ok, false)
  assert.deepEqual(result.added, ['b.html'])
})

test('#239: a fixed page that is still in the baseline fails', () => {
  const result = ratchet([], ['a.html'])
  assert.equal(result.ok, false)
  assert.deepEqual(result.fixed, ['a.html'])
})

test('violationsOf skips pages the check does not apply to', () => {
  const check = { appliesTo: (p) => p.path !== 'skip.html', check: (p) => (p.bad ? 'is bad' : null) }
  const pages = [{ path: 'skip.html', bad: true }, { path: 'a.html', bad: true }, { path: 'b.html', bad: false }]
  assert.deepEqual(violationsOf(check, pages), [{ page: 'a.html', detail: 'is bad' }])
})

test('#239: the report names the invariant, the page and the reason', () => {
  const check = { id: 'INV-02', title: 'legal links' }
  const text = report(check, [{ page: 'b.html', detail: 'no link to Impressum' }], { added: ['b.html'], fixed: [] })
  assert.match(text, /INV-02/)
  assert.match(text, /b\.html: no link to Impressum/)
})

test('#239: the report asks to remove a fixed page from the baseline', () => {
  const text = report({ id: 'INV-02', title: 't' }, [], { added: [], fixed: ['a.html'] })
  assert.match(text, /Remove them from the baseline/)
  assert.match(text, /a\.html/)
})
