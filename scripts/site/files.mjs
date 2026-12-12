/**
 * Which files are the site: the one definition for the build and for all checks.
 */
import fs from 'node:fs'
import path from 'node:path'

/**
 * Directories that never hold pages of the site: tooling, and build output
 * that may lie inside the repository. Dot entries are skipped as well.
 */
const SKIP_DIRS = new Set(['node_modules', 'scripts', 'docs', 'tests', '_site', 'dist'])
// The source of the content and the output of docToolchain lie at the root. A folder of that name further down is part of the site.
const SKIP_AT_ROOT = new Set(['content', 'build'])

/** Site-relative paths of all files below `root`, sorted. */
export function listFiles(root) {
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name) || (dir === root && SKIP_AT_ROOT.has(entry.name))) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) found.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  walk(root)
  return found.sort()
}

/** Files at the root that belong to the tooling: part of the repository, not of the deployed site. */
export const NOT_SERVED = new Set(['package.json', 'package-lock.json', 'lighthouserc.json', 'CLAUDE.md', 'README.md', 'LICENSE', 'dtcw', 'docToolchainConfig.groovy'])
