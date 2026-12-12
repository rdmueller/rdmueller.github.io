/**
 * The style sheet of the site: the parts in content/styles/site/, joined in
 * the order of their names and minified. The repository holds the parts only.
 */
import fs from 'node:fs'
import path from 'node:path'
import CleanCSS from 'clean-css'

export const SHEET_DIR = 'content/styles/site'
export const SHEET_FILE = 'css/style.min.css'

/** The parts, in the order of the cascade: [{ name, css }]. */
export function loadSheetParts(repoDir) {
  const dir = path.join(repoDir, SHEET_DIR)
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith('.css')).sort() : []
  if (!names.length) throw new Error(`${SHEET_DIR}: holds no style sheet`)
  const unnumbered = names.filter((name) => !/^\d{2}-[a-z0-9-]+\.css$/.test(name))
  if (unnumbered.length) throw new Error(`${SHEET_DIR}: ${unnumbered.join(', ')} — a part is named NN-name.css, the number says where it stands`)
  return names.map((name) => ({ name, css: fs.readFileSync(path.join(dir, name), 'utf-8') }))
}

/** The parts as one style sheet. */
export function joinSheet(parts) {
  return parts.map((part) => part.css).join('')
}

/** The style sheet, minified. A rule clean-css cannot read is an error, not a silent loss. */
export function minifySheet(css) {
  const { styles, errors, warnings } = new CleanCSS().minify(css)
  const problems = [...errors, ...warnings]
  if (problems.length) throw new Error(`${SHEET_DIR}: ${problems.join('; ')}`)
  return styles
}

/** The page the build writes: { file, html }. */
export function renderSheet(repoDir) {
  return { file: SHEET_FILE, html: minifySheet(joinSheet(loadSheetParts(repoDir))) }
}
