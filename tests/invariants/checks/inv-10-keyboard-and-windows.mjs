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
      const first = $('body a[href]').first().attr('href') ?? ''
      const leads = first.startsWith('#') && first.length > 1 && $('main').is((_, el) => $(el).attr('id') === first.slice(1))
      if (!leads) problems.push('no skip link to <main> as its first link')
    }
    // rel is a list of words in any case; noreferrer implies noopener.
    const safe = (rel) => rel.toLowerCase().split(/\s+/).some((word) => word === 'noopener' || word === 'noreferrer')
    const open = $('a[target], area[target], form[target]').filter((_, el) => $(el).attr('target').toLowerCase() === '_blank' && !safe($(el).attr('rel') ?? ''))
      .map((_, el) => $(el).attr('href') ?? $(el).attr('action') ?? '(no address)').get()
    if (open.length) problems.push(`${open.length} link(s) into a new window without rel="noopener": ${[...new Set(open)].slice(0, 3).join(', ')}`)
    return problems.length ? problems.join('; ') : null
  },
}
