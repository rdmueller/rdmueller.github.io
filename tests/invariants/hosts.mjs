/**
 * The hosts a page may contact, and which hosts a page names in its markup.
 * (INV-03, story #240)
 *
 * Every allowed host names the section of the privacy policy that covers it.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

export const readAllowedHosts = (file = path.join(HERE, 'allowed-hosts.json')) => JSON.parse(fs.readFileSync(file, 'utf-8'))

/** The host of a reference that leaves the site, or null. */
export function externalHost(ref) {
  const match = /^\s*(?:https?:)?\/\/([^/?#\s]+)/i.exec(ref ?? '')
  if (!match) return null
  return match[1].replace(/^[^@]*@/, '').replace(/:\d+$/, '').toLowerCase()
}

// <link> loads something only for these relations; canonical or alternate do not.
const LOADING_RELS = new Set(['stylesheet', 'preconnect', 'dns-prefetch', 'preload', 'modulepreload', 'prefetch',
  'prerender', 'icon', 'apple-touch-icon', 'manifest'])

// element, attribute: what a browser fetches without being asked.
const LOADING_ATTRIBUTES = [
  ['script', 'src'], ['img', 'src'], ['img', 'srcset'], ['source', 'src'], ['source', 'srcset'], ['iframe', 'src'],
  ['video', 'src'], ['video', 'poster'], ['audio', 'src'], ['track', 'src'], ['embed', 'src'], ['object', 'data'],
  ['input[type=image]', 'src'],
]

const refsOf = (attribute, value) => (attribute === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value])

/**
 * Every host the markup of a page makes the browser contact on load.
 * @returns {Map<string, string>} host → the element that names it
 */
export function hostsInMarkup($) {
  const found = new Map()
  const note = (ref, element) => {
    const host = externalHost(ref)
    if (host && !found.has(host)) found.set(host, element)
  }
  for (const [selector, attribute] of LOADING_ATTRIBUTES) {
    $(`${selector}[${attribute}]`).each((_, el) => {
      for (const ref of refsOf(attribute, $(el).attr(attribute))) note(ref, `<${el.tagName} ${attribute}>`)
    })
  }
  $('link[href]').each((_, el) => {
    const rels = ($(el).attr('rel') ?? '').toLowerCase().split(/\s+/)
    if (rels.some((rel) => LOADING_RELS.has(rel))) note($(el).attr('href'), `<link rel="${rels.join(' ')}">`)
  })
  const css = [...$('style').map((_, el) => $(el).text()).get(), ...$('[style]').map((_, el) => $(el).attr('style')).get()]
  for (const text of css) {
    for (const match of text.matchAll(/(?:url\(\s*|@import\s+)["']?([^"')\s;]+)/gi)) note(match[1], 'CSS')
  }
  return found
}

/** The hosts of `hosts` that the allow-list does not cover. */
export function notAllowed(hosts, allowed) {
  const known = new Set(allowed.map((entry) => entry.host.toLowerCase()))
  return [...hosts].filter((host) => !known.has(host)).sort()
}
