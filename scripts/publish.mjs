/**
 * Publish the built app to gh-pages without breaking anyone's open page.
 *
 * The defect this fixes: publishing used to replace the whole branch, so the
 * hashed asset files the previous page referenced disappeared. A browser that
 * still held the old index showed "the app did not finish loading" until it
 * reloaded. Here the previous assets stay, and only assets no recent index
 * refers to are pruned.
 *
 *   GITHUB_TOKEN=... node scripts/publish.mjs [--keep 5] [--no-build]
 *
 * The build runs first, so the branch always gets the source you just changed.
 * Token needs Contents write on bsvi-technology/pvm.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const dist = join(root, 'dist')
const REPO = 'bsvi-technology/pvm'
const args = process.argv.slice(2)
const keepArg = args.indexOf('--keep')
const KEEP = keepArg >= 0 ? Number(args[keepArg + 1]) : 5
const TOKEN = process.env.GITHUB_TOKEN || ''
const NO_BUILD = args.includes('--no-build')

if (!TOKEN) { console.error('GITHUB_TOKEN is required'); process.exit(1) }

/**
 * Build first, always.
 *
 * The defect this fixes: publishing used to ship whatever happened to be in
 * dist/, so a source change that was never built went out as the previous
 * bundle and a verified fix looked missing on the live site. Publishing now
 * builds unless --no-build is passed on purpose.
 */
if (!NO_BUILD) {
  console.log('Building before publishing…')
  execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
}
if (!existsSync(join(dist, 'index.html'))) { console.error('dist/ has no index.html — run the build first'); process.exit(1) }

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const work = mkdtempSync(join(tmpdir(), 'pvm-publish-'))
const url = `https://x-access-token:${TOKEN}@github.com/${REPO}.git`

try {
  execFileSync('git', ['clone', '--quiet', '--branch', 'gh-pages', '--depth', String(KEEP + 1), url, work], { stdio: ['ignore', 'pipe', 'pipe'] })

  // Every asset the last KEEP published pages still point at has to survive.
  const keep = new Set()
  const indexAt = (rev) => { try { return git(work, 'show', `${rev}:index.html`) } catch { return '' } }
  const collect = (html) => { for (const m of html.matchAll(/assets\/([A-Za-z0-9._-]+)/g)) keep.add(m[1]) }
  collect(readFileSync(join(dist, 'index.html'), 'utf8'))
  for (let i = 0; i <= KEEP; i += 1) collect(indexAt(i === 0 ? 'HEAD' : `HEAD~${i}`))

  // Replace everything except .git and assets/, then merge the new assets in.
  for (const entry of readdirSync(work)) {
    if (entry === '.git' || entry === 'assets') continue
    rmSync(join(work, entry), { recursive: true, force: true })
  }
  for (const entry of readdirSync(dist)) {
    if (entry === 'assets') continue
    cpSync(join(dist, entry), join(work, entry), { recursive: true })
  }
  const assetsDir = join(work, 'assets')
  if (existsSync(assetsDir)) {
    for (const f of readdirSync(assetsDir)) {
      if (!keep.has(f) && statSync(join(assetsDir, f)).isFile()) rmSync(join(assetsDir, f), { force: true })
    }
  }
  cpSync(join(dist, 'assets'), assetsDir, { recursive: true })

  git(work, 'add', '-A')
  const bundle = (readFileSync(join(dist, 'index.html'), 'utf8').match(/assets\/index-[A-Za-z0-9_-]+\.js/) || ['?'])[0]
  const changed = git(work, 'status', '--porcelain')
  if (!changed) { console.log('Nothing to publish: gh-pages already matches dist.'); process.exit(0) }
  git(work, '-c', 'user.name=PVM Agent', '-c', 'user.email=agent@pvm.local', 'commit', '-q', '-m', `Publish ${bundle}`)
  git(work, 'push', '-q', 'origin', 'HEAD:gh-pages')
  console.log(`Published ${bundle}; kept ${keep.size} asset files referenced by the last ${KEEP} pages.`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
