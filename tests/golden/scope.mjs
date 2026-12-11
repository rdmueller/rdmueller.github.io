/**
 * When does the golden master block a pull request? (Story #238)
 *
 * It exists to catch what nobody looks at: a script, a template or a mass
 * edit that drops content on pages the author never opened. A pull request
 * that edits a post is different — the loss is the edit, and the reviewer
 * sees it in the diff. Gating those would turn every typo fix red.
 *
 * So the gate closes on structural changes only. For content changes the
 * comparison still runs and is shown, but does not fail.
 */

/** Paths whose change can alter pages the author did not touch. */
const TOOLING = [/^scripts\//, /^js\//, /^css\//, /^content\/styles\//, /^tests\//, /^\.github\//, /^layouts?\//, /^_includes\//,
  /^package(-lock)?\.json$/, /^lighthouserc\.json$/, /^[^/]*\.config\.[cm]?js$/]

/** More existing pages than a person edits by hand in one pull request. */
export const MASS_EDIT = 5

/**
 * @param {{status: string, path: string}[]} changes  as in `git diff --name-status`
 * @returns {string|null} why the change is structural, or null
 */
export function structuralReason(changes) {
  const tooling = changes.find((change) => TOOLING.some((pattern) => pattern.test(change.path)))
  if (tooling) return `it changes tooling (${tooling.path})`
  const edited = changes.filter((change) => change.path.endsWith('.html') && change.status !== 'A')
  if (edited.length > MASS_EDIT) return `it changes or removes ${edited.length} existing pages`
  return null
}

/** Parses `git diff --name-status` output. A rename counts for both paths. */
export function parseNameStatus(text) {
  return text.split('\n').filter(Boolean).flatMap((line) => {
    const [status, ...paths] = line.split('\t')
    return paths.map((path) => ({ status: status[0], path }))
  })
}
