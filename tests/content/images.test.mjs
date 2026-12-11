import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import * as cheerio from 'cheerio'
import { PREVIEW, planFor, rewriteImages, variantOf, withImages } from '../../scripts/site/images.mjs'
import { builtSite, REPO } from '../lib/built.mjs'
import { listPages, readPage, resolveLocal } from '../lib/site.mjs'

// Story #222: the repository holds originals, the build makes the variants a reader's connection needs.
const SITE = 'https://rdmueller.github.io/'
const KB = 1024
const hero = { width: 1536, height: 1024, bytes: 3400 * KB }
const images = { 'images/blog/hero.png': hero, 'images/blog/avatar.png': { width: 128, height: 85, bytes: 9 * KB },
  'images/logo.png': { width: 1200, height: 400, bytes: 90 * KB }, 'images/tall.jpg': { width: 1024, height: 1536, bytes: 417 * KB },
  'images/huge.jpg': { width: 4000, height: 3000, bytes: 5000 * KB }, 'images/small.jpg': { width: 800, height: 533, bytes: 120 * KB } }
const lookup = (file) => images[file] ?? null
const rewritten = (html, page = 'pages/blog/a.html') => rewriteImages(html, page, lookup)

test('#222: which variants an image gets', () => {
  // Responsive: every step below the original, and the original itself if it is a little wider than the last step.
  assert.deepEqual(planFor(hero), { src: 960, srcset: [480, 960, 1536] })
  assert.deepEqual(planFor(images['images/huge.jpg']), { src: 960, srcset: [480, 960, 1600] })
  assert.deepEqual(planFor(images['images/small.jpg']), { src: 800, srcset: [480, 800] })
  // A light image is served as it is; a fixed size gets one variant, sharp on a dense screen.
  assert.equal(planFor(images['images/blog/avatar.png']), null)
  assert.deepEqual(planFor(images['images/logo.png'], 150), { src: 300, srcset: [] })
  assert.deepEqual(planFor({ width: 400, height: 300, bytes: 200 * KB }), { src: 400, srcset: [] })
  // An image is never shown from fewer pixels than it has: 520 wide is offered as 520, not as 480.
  assert.deepEqual(planFor({ width: 520, height: 390, bytes: 200 * KB }), { src: 520, srcset: [] })
  assert.deepEqual(planFor({ width: 1100, height: 800, bytes: 900 * KB }), { src: 1100, srcset: [480, 1100] })
  // a.png and a.jpg are two images.
  assert.notEqual(variantOf('images/a.png', 480), variantOf('images/a.jpg', 480))
})

test('#222: a page asks for the variants, with addresses from where it lies', () => {
  const { html, wanted } = rewritten('<p><img src="../../images/blog/hero.png" width="1536" height="1024" alt="A &quot;cat&quot;"></p>')
  assert.equal(html, '<p><img src="../../v/images/blog/hero.png.960.webp" srcset="../../v/images/blog/hero.png.480.webp 480w, ../../v/images/blog/hero.png.960.webp 960w, ../../v/images/blog/hero.png.1536.webp 1536w" sizes="(max-width: 800px) 100vw, 800px" width="1536" height="1024" alt="A &quot;cat&quot;"></p>')
  assert.deepEqual(wanted.map((want) => want.file), ['v/images/blog/hero.png.480.webp', 'v/images/blog/hero.png.960.webp', 'v/images/blog/hero.png.1536.webp'])
  assert.deepEqual(wanted[0], { source: 'images/blog/hero.png', width: 480, format: 'webp', file: 'v/images/blog/hero.png.480.webp' })
  // At the root, and from an address that starts at the root.
  assert.match(rewritten('<img src="images/blog/hero.png" alt="">', 'index.html').html, /src="v\/images\/blog\/hero\.png\.960\.webp"/)
  assert.match(rewritten('<img src="/images/blog/hero.png" alt="">', '404.html').html, /src="v\/images\/blog\/hero\.png\.960\.webp"/)
})

test('#222: an image without size gets one; every image after the first waits for the reader', () => {
  const { html } = rewritten('<img src="../../images/blog/hero.png" alt="first">\n<img src="../../images/small.jpg" alt="second">\n<img src="../../images/blog/avatar.png" alt="" loading="eager">\n<img src="../../images/blog/avatar.png" alt="">')
  const $ = cheerio.load(html)
  const [first, second, third, fourth] = $('img').get().map((img) => $(img).attr())
  assert.deepEqual([first.width, first.height, first.loading], ['1536', '1024', undefined])
  assert.deepEqual([second.width, second.height, second.loading], ['800', '533', 'lazy'])
  // What the page says stays; a light image keeps its address.
  assert.equal(third.loading, 'eager')
  assert.deepEqual([fourth.src, fourth.loading, fourth.width], ['../../images/blog/avatar.png', 'lazy', '128'])
})

test('#222: what is no raster image of the site stays as it is', () => {
  for (const tag of ['<img src="../../images/drawing.svg" alt="">', '<img src="https://example.org/a.png" alt="">', '<img src="data:image/png;base64,AAAA" alt="">',
    '<img src="../../images/unknown.png" alt="">', '<img src="../../images/blog/hero.png" srcset="x.png 2x" alt="">', '<img alt="no source">']) {
    assert.deepEqual(rewritten(tag), { html: tag, wanted: [] }, tag)
  }
  // An <img in a comment, a script or a style is text, and does not count as the first image of the page.
  const text = '<!-- <img src="../../images/blog/hero.png"> -->\n<script>const tag = \'<img src="../../images/blog/hero.png">\'</script>\n'
  const after = rewritten(`${text}<img src="../../images/small.jpg" alt="">`).html
  assert.ok(after.startsWith(text))
  assert.doesNotMatch(after, /loading="lazy"/)
  // The letters "src=" inside another attribute are not the address; a ">" inside a value does not end the tag.
  assert.equal(rewritten('<img alt="see src=x, a > b" data-src="y.png" src="../../images/logo.png" width="150">').html,
    '<img alt="see src=x, a > b" data-src="y.png" src="../../v/images/logo.png.300.webp" width="150">')
  assert.equal(rewritten("<IMG SRC='../../images/logo.png' width=150 />").html, '<IMG src="../../v/images/logo.png.300.webp" width=150>')
  // A page that knows how wide it shows an image says so itself.
  assert.match(rewritten('<img src="../../images/blog/hero.png" sizes="220px" alt="">').html, /srcset="[^"]+" sizes="220px" alt=""/)
  // A fixed size narrower than the original: one variant, no srcset; the stated size stays.
  assert.equal(rewritten('<img src="../../images/logo.png" width="150" height="50" alt="Logo" loading="lazy">').html,
    '<img src="../../v/images/logo.png.300.webp" width="150" height="50" alt="Logo" loading="lazy">')
})

test('#222 AC: a link preview is a JPEG of at most 1200 pixels; a light image stays', () => {
  const head = (file) => `<meta property="og:image" content="${SITE}${file}">\n<meta name="twitter:image" content="${SITE}${file}">`
  const { html, wanted } = rewritten(head('images/blog/hero.png'))
  assert.equal(html, head('v/images/blog/hero.png.1200.jpg'))
  assert.deepEqual(wanted, [{ source: 'images/blog/hero.png', width: 1200, format: 'jpg', file: 'v/images/blog/hero.png.1200.jpg' }])
  // A tall image is fitted by its height.
  assert.equal(rewritten(head('images/tall.jpg')).html, head('v/images/tall.jpg.800.jpg'))
  assert.equal(rewritten(head('images/small.jpg')).html, head('images/small.jpg'))
  assert.equal(rewritten('<meta property="og:image" content="https://example.org/images/blog/hero.png">').wanted.length, 0)
})

test('#222: the build makes the variants, never touches an original, and makes each only once', async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'images-'))
  try {
    fs.mkdirSync(path.join(repo, 'images'))
    const original = await sharp({ create: { width: 2000, height: 1000, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer()
    fs.writeFileSync(path.join(repo, 'images/big.png'), original)
    const pages = [{ file: 'index.html', html: `<meta property="og:image" content="${SITE}images/big.png">\n<img src="images/big.png" alt="">` }, { file: 'pages/plain.html', html: '<p>No image.</p>' }]
    const first = await withImages(repo, pages)
    assert.deepEqual(first.pages.map((page) => page.file), ['index.html'])
    assert.deepEqual(first.variants.map((variant) => variant.file), ['v/images/big.png.1200.jpg', 'v/images/big.png.1600.webp', 'v/images/big.png.480.webp', 'v/images/big.png.960.webp'])
    for (const { file, html } of first.variants) {
      const { width, height, format } = await sharp(html).metadata()
      assert.deepEqual([width, height, format], [Number(file.split('.').at(-2)), Number(file.split('.').at(-2)) / 2, file.endsWith('.jpg') ? 'jpeg' : 'webp'], file)
      assert.ok(html.length < original.length, file)
    }
    assert.ok(first.variants[0].html.length <= PREVIEW.bytes)
    assert.ok(fs.readFileSync(path.join(repo, 'images/big.png')).equals(original))
    // The second build takes every variant from the cache: same bytes, nothing new in it.
    const cached = fs.readdirSync(path.join(repo, '.cache/images')).sort()
    const second = await withImages(repo, pages)
    assert.deepEqual(second.variants.map((variant) => variant.html.equals(first.variants.find((other) => other.file === variant.file).html)), [true, true, true, true])
    assert.deepEqual(fs.readdirSync(path.join(repo, '.cache/images')).sort(), cached)
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
})

test('#222: a photo that lies on its side is shown upright, with the size a reader sees', async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'images-'))
  try {
    fs.mkdirSync(path.join(repo, 'images'))
    // Stored 1000 wide and 600 high, marked "turn by 90 degrees": a browser shows it 600 wide and 1000 high.
    const photo = await sharp({ create: { width: 1000, height: 600, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    fs.writeFileSync(path.join(repo, 'images/my photo.jpg'), photo)
    const { pages, variants } = await withImages(repo, [{ file: 'index.html', html: '<img src="images/my%20photo.jpg" alt="">' }])
    assert.equal(pages[0].html, '<img src="v/images/my%20photo.jpg.600.webp" srcset="v/images/my%20photo.jpg.480.webp 480w, v/images/my%20photo.jpg.600.webp 600w" sizes="(max-width: 800px) 100vw, 800px" alt="" width="600" height="1000">')
    const widest = await sharp(variants.find((variant) => variant.file === 'v/images/my photo.jpg.600.webp').html).metadata()
    assert.deepEqual([widest.width, widest.height], [600, 1000])
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
})

test('#222 AC: in the built site no page loads more than 500 kB of images before the reader scrolls, and no link preview weighs more than 300 kB', async () => {
  const site = await builtSite()
  const bytes = (file) => fs.statSync(path.join(site, file)).size
  const heavy = []
  for (const file of listPages(site)) {
    const { $ } = readPage(site, file)
    const eager = new Set($('img[src]').filter((_, img) => $(img).attr('loading') !== 'lazy').map((_, img) => resolveLocal(file, $(img).attr('src'))).get().filter(Boolean))
    const loaded = [...eager].reduce((sum, image) => sum + bytes(image), 0)
    if (loaded > 500 * KB) heavy.push(`${file}: ${Math.round(loaded / KB)} kB of images`)
    for (const meta of $('meta[property="og:image"], meta[name="twitter:image"]').get()) {
      const preview = $(meta).attr('content')
      if (preview?.startsWith(SITE) && bytes(preview.slice(SITE.length)) > PREVIEW.bytes) heavy.push(`${file}: preview of ${Math.round(bytes(preview.slice(SITE.length)) / KB)} kB`)
    }
  }
  assert.deepEqual(heavy, [])
  // The originals are still served under their old addresses: other sites link to them.
  for (const original of ['images/blog/elfi/avatar-elfi.png', 'images/blog/linkedin/yegge-heresy.png']) assert.ok(fs.existsSync(path.join(site, original)), original)
  // Nothing was written back into the repository.
  assert.ok(!fs.existsSync(path.join(REPO, 'v')))
})
