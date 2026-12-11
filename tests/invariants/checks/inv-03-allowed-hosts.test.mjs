import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parsePage } from '../../lib/site.mjs'
import { externalHost, hostsInMarkup, notAllowed, readAllowedHosts } from '../hosts.mjs'
import inv03 from './inv-03-allowed-hosts.mjs'

// Story #240, guards #225.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const check = (html) => inv03.check(parsePage('pages/blog/a.html', html))

test('INV-03: a font from fonts.googleapis.com fails and names the host', () => {
  const detail = check('<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">')
  assert.match(detail, /fonts\.googleapis\.com \(<link rel="stylesheet">\)/)
})

test('INV-03: a preconnect is a contact, too', () => {
  assert.match(check('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'), /fonts\.gstatic\.com/)
})

test('INV-03: images, srcset, iframes, posters and inline CSS are read', () => {
  const hosts = hostsInMarkup(parsePage('a.html', `
    <img src="https://a.example/x.png" srcset="https://b.example/x.png 1x, //c.example/x.png 2x">
    <iframe src="https://www.youtube.com/embed/x"></iframe>
    <video poster="https://d.example/p.jpg"></video>
    <style>body { background: url("https://e.example/bg.png") }</style>
    <p style="background:url(//f.example/bg.png)"></p>`).$)
  assert.deepEqual([...hosts.keys()].sort(),
    ['a.example', 'b.example', 'c.example', 'd.example', 'e.example', 'f.example', 'www.youtube.com'])
})

test('INV-03: links a reader has to click do not count', () => {
  assert.equal(check(`<a href="https://www.youtube.com/watch?v=x">Video</a>
    <link rel="canonical" href="https://rdmueller.github.io/pages/blog/a.html">
    <link rel="alternate" type="application/atom+xml" href="https://elsewhere.example/feed.xml">
    <meta property="og:image" content="https://rdmueller.github.io/images/x.jpg">`), null)
})

test('INV-03: local files and allowed hosts pass', () => {
  assert.equal(check(`<link rel="stylesheet" href="../../css/style.min.css"><img src="../../images/x.jpg">
    <script async src="https://gc.zgo.at/count.js"></script><script src="//gc.zgo.at/count.js"></script>`), null)
})

test('INV-03: the host is read without port, credentials or case', () => {
  assert.equal(externalHost('HTTPS://User@Example.COM:8443/x'), 'example.com')
  assert.equal(externalHost('../images/x.png'), null)
  assert.equal(externalHost('data:image/png;base64,AAAA'), null)
  assert.equal(externalHost('mailto:a@b.example'), null)
})

test('INV-03: notAllowed returns what the list does not cover', () => {
  assert.deepEqual(notAllowed(['b.example', 'gc.zgo.at', 'a.example'], [{ host: 'gc.zgo.at' }]), ['a.example', 'b.example'])
})

test('INV-03: every allowed host names a section of the privacy policy that exists', () => {
  for (const entry of readAllowedHosts()) {
    assert.match(entry.policy ?? '', /^pages\/datenschutz\.html#.+/, `${entry.host} names no section`)
    const [file, anchor] = entry.policy.split('#')
    const page = parsePage(file, fs.readFileSync(path.join(REPO, file), 'utf-8'))
    assert.equal(page.$(`[id="${anchor}"]`).length, 1, `${entry.host}: no element with id "${anchor}" in ${file}`)
    assert.ok(page.$(`[id="${anchor}"]`).text().includes(entry.host),
      `${entry.host} is not named in section #${anchor}`)
  }
})
