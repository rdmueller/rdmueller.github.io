/**
 * INV-05: a page names its language, and its frame speaks it.
 *
 * The frame is the menu bar and the footer. A word of the other language is
 * allowed there only inside an element that says so with `lang`, so a screen
 * reader pronounces it right.
 */
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { frameWords } from '../../../scripts/site/frame.mjs'

// The languages the build has a frame for; it accepts these spellings only.
const LANGUAGES = ['de', 'en']

// What the frame says, by language, from the one menu file. Words both languages share (Trainings, Ralf's Corner) are left out.
const FRAME_WORDS = frameWords(fs.readFileSync(fileURLToPath(new URL('../../../scripts/nav-snippet.html', import.meta.url)), 'utf-8'))
const FRAME = 'nav.navbar, footer.footer'

const langOf = ($, element) => $(element).closest('[lang]').attr('lang')

/** The texts and labels of an element's own, without those of its children. */
const ownTexts = ($, element) => [
  ...$(element).contents().filter((_, node) => node.type === 'text').map((_, node) => $(node).text().trim()).get(),
  $(element).attr('aria-label') ?? '',
].filter(Boolean)

export default {
  id: 'INV-05',
  title: 'a page names its language, and its frame speaks it',
  hint: 'set <html lang="de|en">; the build writes menu and footer in that language (scripts/site/frame.mjs, labels in scripts/nav-snippet.html). A word of the other language needs lang="…" on its element.',
  // A redirect stub shows nothing.
  appliesTo: (page) => !page.isRedirect,
  check(page) {
    const { $ } = page
    const lang = $('html').attr('lang')
    if (!lang) return '<html> names no language'
    if (!LANGUAGES.includes(lang)) return `<html lang="${$('html').attr('lang')}"> is neither de nor en`
    const other = LANGUAGES.find((language) => language !== lang)
    const foreign = new Set()
    $(FRAME).find('*').addBack().each((_, element) => {
      if (langOf($, element) !== lang) return
      for (const text of ownTexts($, element)) {
        for (const word of FRAME_WORDS[other]) {
          // "Manifest" is part of "Manifesto": a word counts only as a whole.
          if (new RegExp(`(^|[^\\p{L}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text)) foreign.add(word)
        }
      }
    })
    return foreign.size ? `the frame of this ${lang} page says in ${other}, unmarked: ${[...foreign].join(', ')}` : null
  },
}
