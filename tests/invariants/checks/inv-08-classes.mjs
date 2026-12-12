import fs from 'node:fs'
import path from 'node:path'
import { resolveLocal } from '../../lib/site.mjs'

const CLASS = /\.(-?[_a-zA-Z][\w-]*)/g
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const classesIn = (css) => new Set([...css.matchAll(CLASS)].map((found) => found[1]))

let siteDir
const sheets = new Map()
const scripts = new Map()
const read = (cache, file, parse) => {
  if (!cache.has(file)) {
    const full = path.join(siteDir, file)
    cache.set(file, parse(fs.existsSync(full) ? fs.readFileSync(full, 'utf-8') : ''))
  }
  return cache.get(file)
}

/**
 * INV-08: every class a page uses means something: it has a rule in a style
 * sheet of the page or in its own <style>, or a script of the page names it
 * (structured data is no script: a keyword excuses no class).
 * A class without either is a leftover, or a rule that was deleted too early.
 */
export default {
  id: 'INV-08',
  title: 'every class a page uses has a rule, or a script that names it',
  hint: 'remove the class from the page, or add its rule to a part of the style sheet in content/styles/site/ or to content/styles/.',
  prepare(dir) {
    siteDir = dir
    sheets.clear()
    scripts.clear()
  },
  check(page) {
    const { $ } = page
    const local = (selector, attribute) => $(selector).map((_, el) => resolveLocal(page.path, $(el).attr(attribute))).get().filter(Boolean)
    const ruled = new Set([...classesIn($('style').text()), ...local('link[rel="stylesheet"][href]', 'href').flatMap((file) => [...read(sheets, file, classesIn)])])
    const code = `${local('script[src]', 'src').map((file) => read(scripts, file, (text) => text)).join('\n')}\n${$('script:not([src]):not([type="application/ld+json"])').text()}`
    const used = new Set($('[class]').map((_, el) => $(el).attr('class').split(/\s+/)).get().filter(Boolean))
    // A script names a class as a whole word: "year" does not excuse "current-year-old".
    const unknown = [...used].filter((name) => !ruled.has(name) && !new RegExp(`(^|[^\\w-])${literal(name)}($|[^\\w-])`).test(code)).sort()
    return unknown.length ? `class${unknown.length > 1 ? 'es' : ''} without rule: ${unknown.join(', ')}` : null
  },
}
