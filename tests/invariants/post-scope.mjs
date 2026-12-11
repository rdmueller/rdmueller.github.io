#!/usr/bin/env node
/**
 * A pull request labelled `post` adds or edits posts and nothing else
 * (story #255): so a post can be reviewed as text, and no change to the
 * machinery travels with it unseen.
 *
 * Usage: node tests/invariants/post-scope.mjs <git range, e.g. HEAD^1..HEAD>
 */
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { parseNameStatus } from '../golden/scope.mjs'

/**
 * What a post may touch: its files, raster images of the blog, the vocabulary
 * of tags, the hand-written index of Elfi's Corner. An SVG can carry a script
 * and every file under images/ is served, so only raster images count.
 */
export const POST_SCOPE = [/^content\/posts\/[^/]+\.(json|html|css)$/, /^content\/comments\/[^/]+\.json$/,
  /^images\/blog\/.+\.(png|jpe?g|webp|gif)$/, /^data\/tags\.json$/, /^pages\/elfi\.html$/]

/**
 * The paths of a change that a post may not make: files outside its scope, and
 * any deletion — a post adds, it takes nothing away.
 * @param {{status: string, path: string}[]} changes  as in `git diff --name-status`
 */
export const outsidePostScope = (changes) => changes
  .filter(({ status, path }) => status === 'D' || !POST_SCOPE.some((allowed) => allowed.test(path)))
  .map(({ status, path }) => (status === 'D' ? `${path} (deleted)` : path))

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const range = process.argv[2]
  if (!range) {
    console.error('Usage: node tests/invariants/post-scope.mjs <git range>')
    process.exit(2)
  }
  const changes = parseNameStatus(execFileSync('git', ['diff', '--name-status', range], { encoding: 'utf-8' }))
  const outside = outsidePostScope(changes)
  if (outside.length) {
    console.error(`The label "post" promises a post only, but ${outside.length} change(s) are not a post's:`)
    for (const file of outside) console.error(`  ${file}`)
    console.error('Remove the label, or move these changes to a pull request of their own.')
    process.exit(1)
  }
  console.log(`Post only: ${changes.length} file(s), all within content/posts, content/comments, images/blog, data/tags.json, pages/elfi.html.`)
}
