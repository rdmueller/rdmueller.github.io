/**
 * The talks of the site, rendered at build time (story #223): the list of
 * pages/talks.html, and the conference cards of the home page with the
 * details each card opens. A reader sees them without JavaScript.
 *
 * Dates are read from the ISO string, never through Date: a talk shows the
 * same day in every time zone.
 */
import { escapeHtml } from './html.mjs'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const partsOf = (iso) => {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!found) throw new Error(`"${iso}" is no ISO date`)
  return { year: found[1], month: found[2], day: found[3] }
}

/** Newest first. On one day the order of the file decides. */
export const newestFirst = (talks) => talks.map((talk, index) => ({ talk, index }))
  .sort((a, b) => b.talk.date.localeCompare(a.talk.date) || a.index - b.index).map(({ talk }) => talk)

/**
 * The conferences a talk belongs to. A talk that names a conference by id
 * belongs to that one. Otherwise: those that name its event as an alias,
 * whatever the letter case. An event held by two conferences names both,
 * separated by " / " ("OOP / Code Days"), and belongs to each. The one rule
 * for every page; an alias belongs to one conference (validate-content).
 */
export function conferencesOf(talk, conferences) {
  if (talk.conference) return conferences.filter((conference) => conference.id === talk.conference)
  const event = talk.event?.trim().toLowerCase()
  if (!event) return []
  const names = new Set([event, ...event.split(' / ')])
  return conferences.filter((conference) => conference.aliases.some((alias) => names.has(alias.toLowerCase())))
}

const isExternal = (url) => /^https?:\/\//.test(url)
/** An address of the data as a page at `root` has to write it: one on this site is relative to the root. */
const from = (root, address) => (isExternal(address) ? address : root + address)

// ─── pages/talks.html ────────────────────────────────────────────────────────

function renderTalk(talk, conferences, root) {
  const { day, month } = partsOf(talk.date)
  const conference = conferencesOf(talk, conferences).find((candidate) => candidate.logo)
  const logo = conference
    ? `<img src="${escapeHtml(from(root, conference.logo))}" alt="${escapeHtml(conference.name)}" class="talk-conf-logo${conference.inverted ? ' conf-logo-inverted' : ''}" width="120" height="40" loading="lazy">`
    : ''
  const where = [talk.event, talk.location].filter(Boolean).join(', ')
  const links = []
  if (talk.url) {
    links.push(isExternal(talk.url)
      ? `<a href="${escapeHtml(talk.url)}" target="_blank" rel="noopener">Event</a>`
      : `<a href="${escapeHtml(root + talk.url)}">Abstract</a>`)
  }
  // main.js opens YouTube videos in the lightbox; without JavaScript the link leads to the video.
  if (talk.video) links.push(`<a href="${escapeHtml(talk.video)}" target="_blank" rel="noopener" data-youtube>Video</a>`)
  return `                            <article class="talk-item">
                                <div class="talk-date"><span class="day">${day}</span> <span class="month">${MONTHS_SHORT[Number(month) - 1]}</span></div>
                                <div class="talk-logo">${logo}</div>
                                <div class="talk-info">
                                    <span class="talk-type">${escapeHtml(talk.type)}</span>
                                    <h3 class="talk-title">${escapeHtml(talk.title)}</h3>${where ? `
                                    <p class="talk-event">${escapeHtml(where)}</p>` : ''}${links.length ? `
                                    <div class="talk-links">${links.join(' ')}</div>` : ''}
                                </div>
                            </article>`
}

/**
 * All talks, grouped by year, newest first. Every year is a section a reader
 * can reach by its link; main.js turns links and sections into tabs.
 * @param root from the page to the site root
 */
export function renderTalksList(talks, conferences, root = '../') {
  const byYear = new Map()
  for (const talk of newestFirst(talks)) {
    const { year } = partsOf(talk.date)
    byYear.set(year, [...(byYear.get(year) ?? []), talk])
  }
  const years = [...byYear.keys()]
  return `            <div class="year-tabs">
                <nav class="tabs-nav" id="tabs-nav" aria-label="Jahre">
${years.map((year) => `                    <a class="tab-btn" href="#talks-${year}">${year}</a>`).join('\n')}
                </nav>
                <div id="tabs-content">
${years.map((year) => `                    <section class="tab-content" id="talks-${year}">
                        <h2 class="tab-year">${year}</h2>
                        <div class="talks-list">
${byYear.get(year).map((talk) => renderTalk(talk, conferences, root)).join('\n')}
                        </div>
                    </section>`).join('\n')}
                </div>
            </div>`
}

// ─── The conferences of the home page ────────────────────────────────────────

/** What a conference card says: the talks held there, once per title and year, newest first. */
export function statsOf(conference, talks) {
  const seen = new Set()
  const held = newestFirst(talks).filter((talk) => conferencesOf(talk, [conference]).length).filter((talk) => {
    const key = `${talk.title}\n${partsOf(talk.date).year}`
    return seen.has(key) ? false : seen.add(key)
  })
  if (!held.length) return null
  const years = held.map((talk) => partsOf(talk.date).year).sort()
  return { talks: held, count: held.length, minYear: years[0], maxYear: years.at(-1) }
}

/** The conferences with a logo, the most visited first; a role (e.g. co-host) ranks above every count. */
export function conferenceCards(conferences, talks) {
  return conferences.filter((conference) => conference.logo)
    .map((conference, index) => ({ conference, stats: statsOf(conference, talks), index }))
    .sort((a, b) => (b.conference.role ? 100 : b.stats?.count ?? 0) - (a.conference.role ? 100 : a.stats?.count ?? 0) || a.index - b.index)
}

const logoClass = (conference) => (conference.inverted ? 'conf-logo-inverted' : 'conf-logo')

function renderCard({ conference, stats }, root) {
  const badge = conference.role
    ? `<span class="conf-badge">${escapeHtml(conference.role)}</span>`
    : stats
      ? `<span class="conf-badge">${stats.count}× Speaker</span> <span class="conf-years">${stats.minYear === stats.maxYear ? stats.minYear : `${stats.minYear}–${stats.maxYear}`}</span>`
      : ''
  return `                <button type="button" class="conference-card" data-conference="${escapeHtml(conference.id)}" aria-label="Details zu ${escapeHtml(conference.name)}">
                    <img src="${escapeHtml(from(root, conference.logo))}" alt="${escapeHtml(conference.name)}" class="${logoClass(conference)}" width="150" height="50" loading="lazy">
                    <span class="visually-hidden">${escapeHtml(conference.name)},</span>
                    <span class="conf-location">${escapeHtml(conference.location ?? '')}</span>${badge ? `
                    <span class="conf-stats">${badge}</span>` : ''}
                </button>`
}

/** The cards of the home page. @param root from the page to the site root */
export function renderConferenceCards(conferences, talks, root = '') {
  return conferenceCards(conferences, talks).map((card) => renderCard(card, root)).join('\n')
}

function renderDetails({ conference, stats }, root) {
  const place = [conference.location ? escapeHtml(conference.location) : '',
    `<a href="${escapeHtml(conference.url)}" target="_blank" rel="noopener">Website →</a>`].filter(Boolean).join(' · ')
  const item = (talk) => {
    const { year, month, day } = partsOf(talk.date)
    const title = escapeHtml(talk.title)
    const linked = talk.url
      ? `<a href="${escapeHtml(from(root, talk.url))}"${isExternal(talk.url) ? ' target="_blank" rel="noopener"' : ''}>${title}</a>`
      : title
    const video = talk.video ? ` <a href="${escapeHtml(talk.video)}" target="_blank" rel="noopener" class="video-link" aria-label="Video: ${title}">▶</a>` : ''
    return `<li><span class="talk-date">${day}.${month}.${year}</span> <span class="talk-type">${escapeHtml(talk.type)}</span> <span class="talk-title">${linked}${video}</span></li>`
  }
  return {
    header: `<img src="${escapeHtml(from(root, conference.logo))}" alt="${escapeHtml(conference.name)}" class="${logoClass(conference)}">` +
      `<h3 id="conf-lightbox-title">${escapeHtml(conference.name)}</h3><p>${place}</p>`,
    body: stats ? `<ul class="conf-talks-list">${stats.talks.map(item).join('')}</ul>` : '<p>Keine Talks gefunden.</p>',
  }
}

/**
 * What each card opens, as a file the home page loads on the first click:
 * { <conference id>: { header, body } }, both HTML. The build is the only
 * place that decides which talk belongs to which conference.
 */
export function renderConferenceDetails(conferences, talks, root = '') {
  const details = Object.fromEntries(conferenceCards(conferences, talks).map((card) => [card.conference.id, renderDetails(card, root)]))
  return `${JSON.stringify(details, null, 1)}\n`
}
