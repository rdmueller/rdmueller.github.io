/** Text as it may stand in HTML, between tags and inside double-quoted attributes. */
export const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

/** "2026-12-11" → "11. Dezember 2026". Taken from the string: no time zone can shift the day. */
export function germanDate(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return `${day}. ${MONTHS[month - 1]} ${year}`
}

/** JSON for a <script type="application/ld+json">: no "</script>" can end the block early. */
export const jsonForScript = (value, indent) =>
  JSON.stringify(value, null, 2).replace(/</g, '\\u003c').split('\n').map((line) => indent + line).join('\n')
