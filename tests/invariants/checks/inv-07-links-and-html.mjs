import { HtmlValidate } from 'html-validate'
import { resolveLocal } from '../../lib/site.mjs'

const SITE_URL = 'https://rdmueller.github.io/'

// A small, explicit rule set: what breaks a page for a reader or a parser.
const validator = new HtmlValidate({
  root: true,
  rules: {
    'no-dup-id': 'error',
    'no-dup-attr': 'error',
    'close-order': 'error',
    'close-attr': 'error',
    'element-permitted-content': 'error',
    'element-permitted-parent': 'error',
    'element-required-content': 'error',
    'wcag/h37': 'error', // <img> needs alt
  },
})

// element, attribute: references a reader follows or a browser loads.
const REFERENCES = [
  ['a', 'href'], ['area', 'href'], ['link', 'href'], ['img', 'src'], ['img', 'srcset'], ['script', 'src'],
  ['source', 'src'], ['source', 'srcset'], ['iframe', 'src'], ['video', 'src'], ['video', 'poster'], ['audio', 'src'],
]
// Absolute addresses of the site that search engines and link previews read.
const ABSOLUTE = ['link[rel="canonical"]', 'meta[property="og:url"]', 'meta[property="og:image"]', 'meta[name="twitter:image"]']

const refsOf = (attribute, value) => (attribute === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value])

const decode = (text) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

function brokenReferences(page, site) {
  const found = new Set()
  const follow = (ref, base = page.path) => {
    if (!ref) return
    if (ref.startsWith('#')) {
      const anchor = decode(ref.slice(1))
      // "#" and "#top" scroll to the top by definition.
      if (anchor && anchor !== 'top' && !site.anchorsOf(page.path).has(anchor)) found.add(`${ref} (no such anchor)`)
      return
    }
    const target = resolveLocal(base, ref)
    if (target === null) return
    if (!site.has(target)) {
      found.add(`${ref} (no such file)`)
      return
    }
    const anchor = decode(new URL(ref, 'http://site.invalid/').hash.slice(1))
    const anchors = site.anchorsOf(target)
    if (anchor && anchors && !anchors.has(anchor)) found.add(`${ref} (no such anchor)`)
  }
  for (const [selector, attribute] of REFERENCES) {
    page.$(`${selector}[${attribute}]`).each((_, el) => refsOf(attribute, page.$(el).attr(attribute)).forEach((ref) => follow(ref)))
  }
  for (const selector of ABSOLUTE) {
    page.$(selector).each((_, el) => {
      const address = page.$(el).attr('href') ?? page.$(el).attr('content') ?? ''
      if (address.startsWith(SITE_URL)) follow(`/${address.slice(SITE_URL.length)}`, 'index.html')
    })
  }
  return [...found]
}

function invalidHtml(page) {
  const { results } = validator.validateStringSync(page.html, page.path)
  return results.flatMap((result) => result.messages).map((m) => `line ${m.line}: ${m.message} [${m.ruleId}]`)
}

const few = (items, limit = 5) => (items.length > limit ? [...items.slice(0, limit), `… and ${items.length - limit} more`] : items)

/** INV-07: no broken internal link or anchor, valid HTML. */
export default {
  id: 'INV-07',
  title: 'no broken internal link, valid HTML',
  hint: 'correct the address or the markup. An anchor that only a script creates does not count: ' +
    'give the element an id in the HTML. Rules: tests/invariants/checks/inv-07-links-and-html.mjs.',
  check(page, site) {
    const problems = [...brokenReferences(page, site), ...invalidHtml(page)]
    return problems.length ? few(problems).join('; ') : null
  },
}
