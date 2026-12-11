import { hostsInMarkup, notAllowed, readAllowedHosts } from '../hosts.mjs'

const allowed = readAllowedHosts()

/**
 * INV-03: a page contacts only hosts the privacy policy names.
 * This is the reading of the markup; tests/invariants/browser.mjs reads the
 * stylesheets and loads the pages to catch what scripts request.
 */
export default {
  id: 'INV-03',
  title: 'pages contact only hosts the privacy policy names',
  hint: 'serve the file from this site (fonts/, images/, js/). A host that must stay needs a section in ' +
    'pages/datenschutz.html and an entry in tests/invariants/allowed-hosts.json.',
  check(page) {
    const hosts = hostsInMarkup(page.$)
    const foreign = notAllowed(hosts.keys(), allowed, page.path)
    return foreign.length ? `loads from ${foreign.map((host) => `${host} (${hosts.get(host)})`).join(', ')}` : null
  },
}
