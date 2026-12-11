/** Text as it may stand in HTML, between tags and inside double-quoted attributes. */
export const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const MONTHS = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}

/**
 * "2026-12-11" → "11. Dezember 2026" (de) or "11 December 2026" (en).
 * Taken from the string: no time zone can shift the day.
 */
export function longDate(iso, lang) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const [year, month, day] = (match ?? []).slice(1).map(Number)
  if (!match || month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`"${iso}" is no date of the form YYYY-MM-DD`)
  if (!Object.hasOwn(MONTHS, lang)) throw new Error(`no date format for the language "${lang}"`)
  return lang === 'de' ? `${day}. ${MONTHS.de[month - 1]} ${year}` : `${day} ${MONTHS.en[month - 1]} ${year}`
}

/** JSON for a <script type="application/ld+json">: no "</script>" can end the block early. */
export const jsonForScript = (value, indent) =>
  JSON.stringify(value, null, 2).replace(/</g, '\\u003c').split('\n').map((line) => indent + line).join('\n')
