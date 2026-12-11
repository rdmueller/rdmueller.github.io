import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../../scripts/build-site.mjs'

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

let built
/**
 * The site as it is deployed: the repository built into a directory of its own.
 * Built once per test process and removed when the process ends.
 */
export function builtSite() {
  built ??= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'built-site-'))
    process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }))
    await build(REPO, dir)
    return dir
  })()
  return built
}
