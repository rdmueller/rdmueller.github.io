import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import check from './inv-08-classes.mjs'
import { parsePage } from '../../lib/site.mjs'

// Story #244, INV-08: no class without a meaning.
function siteWith(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'classes-'))
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), text)
  }
  check.prepare(dir)
  const head = '<link rel="stylesheet" href="../css/style.min.css"><script src="../js/main.js"></script>'
  return { told: (body, own = '') => check.check(parsePage('pages/a.html', `<html><head>${head}${own}</head><body>${body}</body></html>`)), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }
}

test('#244 INV-08: a class with a rule in the style sheet, in the page\'s own style or named by a script passes', () => {
  const { told, remove } = siteWith({ 'css/style.min.css': '.card,.card-title:hover{color:red}@media (max-width:1.5rem){.wide{display:none}}', 'js/main.js': "document.querySelectorAll('.current-year')" })
  try {
    assert.equal(told('<div class="card wide"><h2 class="card-title">T</h2><span class="current-year">2031</span></div>'), null)
    assert.equal(told('<p class="own">x</p>', '<style>.own { color: blue; }</style>'), null)
    assert.equal(told('<p class="hook">x</p>', '<script>document.querySelector(".hook")</script>'), null)
    assert.equal(told('<p>no class</p>'), null)
  } finally {
    remove()
  }
})

test('#244 INV-08: a class without rule is named; a part of another name does not count', () => {
  const { told, remove } = siteWith({ 'css/style.min.css': '.card{color:red}.card-title-large{font-size:2em}', 'js/main.js': "el.classList.add('current-year-old')" })
  try {
    assert.equal(told('<div class="card leftover">x</div>'), 'class without rule: leftover')
    assert.equal(told('<div class="zeta alpha card">x</div>'), 'classes without rule: alpha, zeta')
    // .5rem and file names are no classes; "card-title" is not ruled by ".card-title-large", "current-year" not named by "current-year-old".
    assert.equal(told('<h2 class="card-title">T</h2><span class="current-year">x</span>'), 'classes without rule: card-title, current-year')
  } finally {
    remove()
  }
})

test('#244 INV-08: structured data excuses no class, and an odd class name does not break the check', () => {
  const { told, remove } = siteWith({ 'css/style.min.css': '.card{color:red}', 'js/main.js': "const axb = 'c  '" })
  try {
    assert.equal(told('<p class="tag">x</p>', '<script type="application/ld+json">{"keywords":"tag"}</script>'), 'class without rule: tag')
    assert.equal(told('<p class="c++ x( a.b">x</p>'), 'classes without rule: a.b, c++, x(')
  } finally {
    remove()
  }
})
