/**
 * INV-10: a page with the menu bar lets a keyboard skip it — its first link
 * leads to <main>. And a link that opens a new window carries rel="noopener":
 * the page it opens gets no handle on this one.
 */
export default {
  id: 'INV-10',
  title: 'a page with a menu offers a skip link; a link into a new window carries rel="noopener"',
  hint: 'the skip link comes with the place <!-- site:navbar --> (scripts/site/frame.mjs). A link: write target="_blank" rel="noopener".',
  appliesTo: (page) => !page.isRedirect,
  check(page) {
    const { $ } = page
    const problems = []
    if ($('nav.navbar').length) {
      const target = ($('body a[href]').first().attr('href') ?? '').replace(/^#/, '')
      const first = $('body a[href]').first().attr('href') ?? ''
      if (!first.startsWith('#') || !target || !$('main').is((_, el) => $(el).attr('id') === target)) problems.push('no skip link to <main> as its first link')
    }
    const open = $('a[target="_blank"]').filter((_, el) => !/(^|\s)noopener(\s|$)/.test($(el).attr('rel') ?? '')).map((_, el) => $(el).attr('href')).get()
    if (open.length) problems.push(`${open.length} link(s) into a new window without rel="noopener": ${[...new Set(open)].slice(0, 3).join(', ')}`)
    return problems.length ? problems.join('; ') : null
  },
}
