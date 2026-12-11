import { test } from 'node:test'
import assert from 'node:assert/strict'
import check from './inv-05-language.mjs'
import { parsePage } from '../../lib/site.mjs'
import { frameWords, renderFooter, renderNav, renderNavbar } from '../../../scripts/site/frame.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Story #243, INV-05; guards the decision of #228: English pages get an English frame.
const NAV = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../scripts/nav-snippet.html'), 'utf-8')
const page = (lang, frame) => parsePage('pages/x.html', `<!DOCTYPE html><html${lang ? ` lang="${lang}"` : ''}><body>${frame}<main><p>Vorträge and Talks, Kontakt and Contact.</p></main></body></html>`)
const frameOf = (lang) => `${renderNavbar(NAV, '../', 'Vorträge', lang)}\n${renderFooter('', 2031, lang)}`

test('#243 INV-05: the frame the build writes passes, in both languages', () => {
  assert.equal(check.check(page('de', frameOf('de'))), null)
  assert.equal(check.check(page('en', frameOf('en'))), null)
})

test('#243 INV-05: a page without language, or with one the site does not speak, is named', () => {
  assert.equal(check.check(page('', frameOf('de'))), '<html> names no language')
  assert.equal(check.check(page('fr', frameOf('de'))), '<html lang="fr"> is neither de nor en')
  // The build has a frame for "de" and "en", in this spelling only.
  assert.equal(check.check(page('en-GB', frameOf('en'))), '<html lang="en-GB"> is neither de nor en')
})

test('#228 AC: an English page with the German frame fails and names the words', () => {
  const told = check.check(page('en', frameOf('de')))
  assert.match(told, /^the frame of this en page says in de, unmarked: /)
  for (const word of ['Über mich', 'Manifest', 'Vorträge', 'Kontakt', 'Menü öffnen', 'Alle Rechte vorbehalten', 'Impressum', 'Datenschutz']) assert.ok(told.includes(word), word)
  assert.match(check.check(page('de', frameOf('en'))), /says in en, unmarked: .*Talks.*Open menu.*All rights reserved/)
})

test('#243 INV-05: a marked word passes; the text of the page itself is not the frame; whole words only', () => {
  assert.equal(check.check(page('en', '<footer class="footer"><nav lang="de"><a href="i.html">Impressum</a></nav></footer>')), null)
  assert.match(check.check(page('en', '<footer class="footer"><a href="i.html">Impressum</a></footer>')), /Impressum/)
  // "Manifesto" on an English page is not the German "Manifest".
  assert.equal(check.check(page('en', '<nav class="navbar"><a href="m.html">Manifesto</a></nav>')), null)
  assert.equal(check.check(page('de', '<nav class="navbar"><a href="c.html">Kontaktformular</a></nav>')), null)
})

test('#243 INV-05: the words come from the one menu file, so a new entry is guarded at once', () => {
  const words = frameWords(NAV.replace('</ul>', '<li><a href="{ROOT}n.html" data-en="News">Neues</a></li></ul>'))
  assert.ok(words.de.includes('Neues') && words.en.includes('News'))
  assert.ok(words.de.includes('Vorträge') && words.en.includes('Talks') && words.de.includes('Impressum'))
  // What both languages say alike tells nothing.
  for (const shared of ['Trainings', "Ralf's Corner"]) assert.ok(!words.de.includes(shared) && !words.en.includes(shared), shared)
  assert.match(check.check(page('en', '<nav class="navbar"><a href="c.html">KONTAKT</a></nav>')), /Kontakt/)
})

test('#228: an entry of the menu without English label stops the build, however it is wrapped', () => {
  for (const entry of ['<a href="{ROOT}n.html">Neu</a>', '<a\n href="{ROOT}n.html">Neu</a>', '<a\thref="{ROOT}n.html">Neu</a>']) {
    assert.throws(() => renderNav(NAV.replace('</ul>', `<li>${entry}</li></ul>`), '', undefined, 'en'), /names its English label/, entry)
  }
  const wrapped = renderNav(NAV.replace('</ul>', '<li><a\n   href="{ROOT}n.html"\n   data-en="News">Neues</a></li></ul>'), '', undefined, 'en')
  assert.match(wrapped, /<a href="n\.html">News<\/a>/)
  assert.doesNotMatch(wrapped, /data-en|Neues/)
})

test('#243 INV-05: a redirect stub is not judged', () => {
  assert.equal(check.appliesTo(parsePage('a.html', '<html><head><meta http-equiv="refresh" content="0; url=b.html"></head></html>')), false)
})
