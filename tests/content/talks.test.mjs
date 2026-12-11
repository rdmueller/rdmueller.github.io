import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import * as cheerio from 'cheerio'
import { REPO } from '../lib/built.mjs'
import { renderSite } from '../../scripts/build-site.mjs'
import { conferenceCards, conferencesOf, newestFirst, renderConferenceCards, renderConferenceDetails, renderTalksList, statsOf } from '../../scripts/site/talks.mjs'

// Story #223: talks and conference cards are rendered at build time.
const CONFERENCES = [
  { id: 'land', name: 'Java & Land', aliases: ['JavaLand', 'JL'], logo: 'images/c/land.png', url: 'https://land.example', location: 'Brühl', inverted: false },
  { id: 'oop', name: 'OOP', aliases: ['OOP'], logo: 'images/c/oop.png', url: 'https://oop.example', location: 'München', inverted: true },
  { id: 'days', name: 'Code Days', aliases: ['Code Days'], logo: 'images/c/days.png', url: 'https://days.example', location: 'München', inverted: false },
  { id: 'tv', name: 'TV', aliases: ['tv'], logo: 'images/c/tv.png', url: 'https://tv.example', location: 'Online', inverted: false, role: 'Co-Moderator' },
  { id: 'nologo', name: 'No Logo', aliases: ['NoLogo'], url: 'https://n.example', location: 'X', inverted: false },
]
const TALKS = [
  { title: 'Old', event: 'javaland', location: 'Brühl', date: '2019-03-19', type: 'Talk', url: 'https://land.example/old' },
  { title: 'New Year <b>', event: 'JL', location: 'Brühl', date: '2026-01-01', type: 'Keynote', video: 'https://www.youtube.com/watch?v=abcdefghijk' },
  { title: 'Twice', event: 'JavaLand', date: '2026-01-01', type: 'Talk' },
  { title: 'Twice', event: 'JavaLand', date: '2026-03-02', type: 'Workshop' },
  { title: 'Joint', event: 'OOP / Code Days', location: 'München', date: '2020-02-04', type: 'Talk', url: 'dark-factory/' },
  { title: 'Elsewhere', event: 'JUG Nowhere', date: '2025-12-31', type: 'Talk' },
  { title: 'No event', date: '2025-06-01', type: 'Podcast' },
]

test('#223: a talk belongs to the conferences that name its event as an alias; a joint event to each of them', () => {
  const ids = (talk) => conferencesOf(talk, CONFERENCES).map((conference) => conference.id)
  assert.deepEqual(ids(TALKS[0]), ['land']) // whatever the letter case
  assert.deepEqual(ids(TALKS[4]), ['oop', 'days'])
  assert.deepEqual(ids(TALKS[5]), []) // "JUG Nowhere" contains no alias as a whole
  assert.deepEqual(ids({ title: 'x', event: 'Land' }), []) // part of a name is no match
  assert.deepEqual(ids(TALKS[6]), [])
  // A talk that names its conference by id belongs to that one, whatever its event says.
  assert.deepEqual(ids({ title: 'x', event: 'JavaLand', conference: 'oop' }), ['oop'])
})

test('#223: a logo on another host keeps its address; one on this site is reached from the page', () => {
  const far = [{ ...CONFERENCES[0], logo: 'https://cdn.example/land.png' }]
  assert.equal(cheerio.load(renderTalksList(TALKS, far, '../'))('.talk-logo img').first().attr('src'), 'https://cdn.example/land.png')
  assert.equal(cheerio.load(renderConferenceCards(far, TALKS, ''))('img').attr('src'), 'https://cdn.example/land.png')
  assert.match(JSON.parse(renderConferenceDetails(far, TALKS, '')).land.header, /src="https:\/\/cdn\.example\/land\.png"/)
  assert.equal(cheerio.load(renderConferenceCards(CONFERENCES, TALKS, '../'))('img').first().attr('src'), '../images/c/tv.png')
})

test('#223 AC: the list shows every talk under its year, newest first, with the values of its entry', () => {
  const $ = cheerio.load(renderTalksList(TALKS, CONFERENCES))
  assert.deepEqual($('.tab-btn').map((_, a) => $(a).attr('href')).get(), ['#talks-2026', '#talks-2025', '#talks-2020', '#talks-2019'])
  assert.deepEqual($('section.tab-content').map((_, s) => `${s.attribs.id}:${$(s).find('h2.tab-year').text()}:${$(s).find('.talk-item').length}`).get(),
    ['talks-2026:2026:3', 'talks-2025:2025:2', 'talks-2020:2020:1', 'talks-2019:2019:1'])
  assert.deepEqual($('#talks-2026 .talk-title').map((_, h) => $(h).text()).get(), ['Twice', 'New Year <b>', 'Twice']) // one day: the order of the file
  const item = $('#talks-2026 .talk-item').eq(1)
  assert.equal(item.find('.day').text() + item.find('.month').text(), '01Jan')
  assert.equal(item.find('.talk-type').text(), 'Keynote')
  assert.equal(item.find('.talk-event').text(), 'JL, Brühl')
  assert.equal(item.find('.talk-logo img').attr('src'), '../images/c/land.png')
  assert.equal(item.find('.talk-logo img').attr('alt'), 'Java & Land')
  const video = item.find('.talk-links a')
  assert.deepEqual([video.text(), video.attr('href'), video.attr('data-youtube')], ['Video', 'https://www.youtube.com/watch?v=abcdefghijk', ''])
  // An address on this site is the abstract, another one the event.
  const joint = $('#talks-2020 .talk-links a')
  assert.deepEqual([joint.text(), joint.attr('href'), joint.attr('target')], ['Abstract', '../dark-factory/', undefined])
  assert.equal($('#talks-2020 .talk-logo img').attr('class'), 'talk-conf-logo conf-logo-inverted')
  const old = $('#talks-2019 .talk-links a')
  assert.deepEqual([old.text(), old.attr('href'), old.attr('target'), old.attr('rel')], ['Event', 'https://land.example/old', '_blank', 'noopener'])
  // No conference, no event: an empty logo box keeps the columns, and no empty paragraph.
  assert.equal($('#talks-2025 .talk-item').eq(1).find('.talk-logo').children().length, 0)
  assert.equal($('#talks-2025 .talk-item').eq(1).find('.talk-event').length, 0)
  assert.equal($('#talks-2025 .talk-item').eq(0).find('.talk-links').length, 0)
})

test('#223: values of an entry cannot break out of the markup; a date that is no ISO date stops the build', () => {
  assert.doesNotMatch(renderTalksList(TALKS, CONFERENCES), /<b>/)
  assert.doesNotMatch(renderConferenceCards(CONFERENCES, TALKS), /Java & Land/)
  assert.throws(() => renderTalksList([{ title: 'x', date: '5 Jan 2026', type: 'Talk' }], CONFERENCES), /"5 Jan 2026" is no ISO date/)
})

test('#223: a card counts the talks of its conference once per title and year', () => {
  const land = statsOf(CONFERENCES[0], TALKS)
  assert.deepEqual([land.count, land.minYear, land.maxYear], [3, '2019', '2026'])
  assert.deepEqual(land.talks.map((talk) => `${talk.title} ${talk.date}`), ['Twice 2026-03-02', 'New Year <b> 2026-01-01', 'Old 2019-03-19'])
  assert.equal(statsOf(CONFERENCES[3], TALKS), null)
})

test('#223 AC: the cards show the conferences with a logo, a role first, then the most visited', () => {
  assert.deepEqual(conferenceCards(CONFERENCES, TALKS).map((card) => card.conference.id), ['tv', 'land', 'oop', 'days'])
  const $ = cheerio.load(renderConferenceCards(CONFERENCES, TALKS))
  const cards = $('button.conference-card')
  assert.deepEqual(cards.map((_, card) => $(card).attr('data-conference')).get(), ['tv', 'land', 'oop', 'days'])
  assert.equal(cards.eq(1).attr('aria-label'), 'Details zu Java & Land')
  assert.equal(cards.eq(1).find('img').attr('src'), 'images/c/land.png')
  assert.equal(cards.eq(1).find('.conf-location').text(), 'Brühl')
  // The name is text of the card, so the text version of the page names the conference.
  assert.equal(cards.eq(1).text().replace(/\s+/g, ' ').trim(), 'Java & Land, Brühl 3× Speaker 2019–2026')
  assert.deepEqual([cards.eq(1).find('.conf-badge').text(), cards.eq(1).find('.conf-years').text()], ['3× Speaker', '2019–2026'])
  assert.deepEqual([cards.eq(2).find('.conf-badge').text(), cards.eq(2).find('.conf-years').text()], ['1× Speaker', '2020'])
  assert.deepEqual([cards.eq(0).find('.conf-badge').text(), cards.eq(0).find('.conf-years').length], ['Co-Moderator', 0])
  assert.equal(cards.eq(2).find('img').attr('class'), 'conf-logo-inverted')
})

test('#223: what a card opens names the conference and lists its talks with their dates', () => {
  const details = JSON.parse(renderConferenceDetails(CONFERENCES, TALKS))
  assert.deepEqual(Object.keys(details), ['tv', 'land', 'oop', 'days'])
  const header = cheerio.load(details.land.header)
  assert.equal(header('#conf-lightbox-title').text(), 'Java & Land')
  assert.equal(header('p').text(), 'Brühl · Website →')
  assert.equal(header('a').attr('href'), 'https://land.example')
  const body = cheerio.load(details.land.body)
  assert.deepEqual(body('li').map((_, li) => body(li).children().map((__, part) => body(part).text()).get().join('|')).get(),
    ['02.03.2026|Workshop|Twice', '01.01.2026|Keynote|New Year <b> ▶', '19.03.2019|Talk|Old'])
  assert.equal(body('li').first().text(), '02.03.2026 Workshop Twice')
  assert.equal(body('li').eq(2).find('a').attr('href'), 'https://land.example/old')
  assert.equal(body('.video-link').attr('aria-label'), 'Video: New Year <b>')
  assert.equal(cheerio.load(details.tv.body)('p').text(), 'Keine Talks gefunden.')
})

test('#223 AC: dates are the same in every time zone', () => {
  const script = `import('${path.join(REPO, 'scripts/site/talks.mjs')}').then((m) => console.log(m.renderTalksList(${JSON.stringify(TALKS)}, ${JSON.stringify(CONFERENCES)}) + m.renderConferenceDetails(${JSON.stringify(CONFERENCES)}, ${JSON.stringify(TALKS)})))`
  const inZone = (zone) => execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: zone }, encoding: 'utf-8' })
  const west = inZone('America/Los_Angeles')
  assert.equal(west, inZone('Pacific/Kiritimati'))
  assert.match(west, /id="talks-2026"[^]*<span class="day">01<\/span> <span class="month">Jan<\/span>/)
  assert.deepEqual(newestFirst(TALKS).map((talk) => talk.date).slice(0, 3), ['2026-03-02', '2026-01-01', '2026-01-01'])
})

test('#223 AC: the built pages list all talks and all conference logos, and the text version of the talks page names them', async () => {
  const pages = new Map((await renderSite(REPO)).map((page) => [page.file, page.html]))
  const talks = JSON.parse(fs.readFileSync(path.join(REPO, 'data/talks.json'), 'utf-8'))
  const conferences = JSON.parse(fs.readFileSync(path.join(REPO, 'data/conferences.json'), 'utf-8'))
  const page = cheerio.load(pages.get('pages/talks.html'))
  assert.equal(page('.talk-item').length, talks.length)
  assert.equal(page('#talks-intro').text().replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' '), `Über ${talks.length} Vorträge`)
  assert.equal(page('script:not([src]):not([type="application/ld+json"])').length, 0) // nothing is rendered in the browser; JSON-LD is data
  for (const img of page('.talk-logo img').get()) assert.ok(fs.existsSync(path.join(REPO, 'pages', page(img).attr('src'))), page(img).attr('src'))
  const text = pages.get('text/pages-talks.txt')
  for (const talk of talks) assert.ok(text.includes(talk.title), talk.title)
  const home = cheerio.load(pages.get('index.html'))
  assert.equal(home('#conference-logos .conference-card').length, conferences.filter((conference) => conference.logo).length)
  for (const img of home('.conference-card img').get()) assert.ok(fs.existsSync(path.join(REPO, home(img).attr('src'))), home(img).attr('src'))
  const details = JSON.parse(pages.get('data/conference-details.json'))
  assert.deepEqual(Object.keys(details), home('.conference-card').map((_, card) => home(card).attr('data-conference')).get())
  // Every talk with a conference appears in what a card opens, or the conference has no logo.
  assert.match(details.javaland.body, /conf-talks-list/)
})
