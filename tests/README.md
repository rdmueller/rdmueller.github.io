# Checks

Everything here runs against the site as it is served: the build output in
`_site/`. The repository holds the sources only. Needs Node 22.

```bash
npm run validate  # content against its schemas (content/schemas, docs/adr/ADR-001)
npm test          # unit tests of the checks themselves
npm run check     # builds the site, then: site invariants, with ratchet baselines
```

## Site invariants

Each invariant is one file in `invariants/checks/` with an ID (`INV-02`), and a
baseline in `invariants/baseline/` that lists the pages known to violate it.

- A violation that is **not** in the baseline fails.
- A baseline entry that is **no longer** violated fails too, until it is removed:
  `npm run check -- --prune`. So a baseline only shrinks.
- CI also compares each baseline with the one on `main`: an entry added by hand
  fails.
- A new invariant gets its first baseline once: `npm run check -- --init INV-xx`.
  There is no flag that accepts new violations of an existing invariant.

| ID | Invariant |
|---|---|
| INV-01 | Content is present without JavaScript: at least 95 % of the text of `<main>` |
| INV-02 | Every page links to Impressum and Datenschutz |
| INV-03 | Pages contact only hosts the privacy policy names |
| INV-04 | Every indexable page carries complete metadata: canonical address, description, `og:image` that exists, JSON-LD that parses, exactly one `<h1>`; the index and the posts of Ralf's Corner offer the feed |
| INV-05 | A page names its language (`de` or `en`), and its menu bar and footer speak it; a word of the other language carries `lang` |
| INV-06 | A page stays within its budgets: 500 kB of images loaded at once, 300 kB for the link preview, 30 kB of scripts. What a browser really loads on a first visit measures `tests/site/images.test.mjs` |
| INV-07 | No broken internal link or anchor, valid HTML (a small rule set of html-validate) |
| INV-08 | Every class a page uses has a rule (in a style sheet of the page or its own `<style>`), or a script of the page names it |
| INV-09 | Building twice yields the same site, byte for byte. A test, not a check of pages: `tests/content/build-site.test.mjs`. Both builds read the same image cache, so it does not prove that the image encoder is deterministic |
| INV-10 | A page with the menu bar offers a skip link to its `<main>` as first link; a link into a new window carries `rel="noopener"` |

### INV-01: content without JavaScript

The check renders every page twice in a browser, with and without JavaScript,
and compares the length of the visible text of `<main>`. Requests that leave
the site are refused in both runs, so the result does not depend on the
network. `npm run check` therefore needs the browser:
`npx playwright install chromium`.

### INV-03: allowed hosts

`invariants/allowed-hosts.json` lists the hosts a page may contact. Each entry
names the section of `pages/datenschutz.html` that covers it; a test fails when
the section is missing or does not name the host.

Two checks read the list:

- `npm run check` reads the markup: `<script>`, `<link rel="stylesheet">`,
  `<img>`, `<iframe>`, inline CSS and the like.
- `npm run check:hosts` reads every stylesheet for `url()` and `@import`, then
  loads every page in a browser and records the hosts it asks for. It refuses
  each request that leaves the site, so the run contacts nobody.

An entry with `pages` allows its host on those pages only.

Limit: a refused script never runs. The hosts it would ask for in turn (the
count of GoatCounter) stay unseen and are listed
by hand.

A link a reader has to click is no contact. To embed something from another
host, load it only after a click.

## Build

`npm run build:site` builds the site into `_site/` (ADR-003): validate, render,
copy. Every post is generated through the layout `scripts/site/post-page.mjs`
from its content files in `content/posts/`: the record `<slug>.json`, the body
`<slug>.html` (the blocks between hero and comments) and, where a post needs
styles of its own, `<slug>.css`. A hand-written page gets menu bar and footer of the site; every other file is copied as it is.

The build also generates the blog index and the feed (`scripts/site/blog-index.mjs`)
and what follows from the pages (`scripts/site/derived.mjs`): `sitemap.xml`,
the text versions in `text/` and the TalkItOver button between the two markers
of `index.html`. A hand-written page marks two places, `<!-- site:navbar -->` and
`<!-- site:footer -->`; the build puts the frame there (`scripts/site/frame.mjs`),
with the menu from `scripts/nav-snippet.html` and in the language of the page:
every entry of the menu carries its German label as text and its English one in `data-en`.

The build makes lighter variants of the images (`scripts/site/images.mjs`, ADR-004):
WebP in up to three widths under `v/`, a JPEG for link previews. The pages of
the built site ask for the variants; the sources name the originals, which
stay in the repository untouched. Variants are kept in `.cache/images/`, so
only the first build takes a few seconds longer.

A hand-written page with the frame gets a description of itself for search
engines (JSON-LD `WebPage`), made from what its `<head>` says: address, title,
description, language; the blog index is a `Blog`. A page that carries its own
JSON-LD, names no canonical address or asks not to be listed (`noindex`) stays as it is.

A hand-written page carries no `<style>` of its own. It asks for rule sets by
name, `<!-- site:style talk-detail -->` or several, `<!-- site:style dark-factory lang-toggle -->`;
the build puts `content/styles/<name>.css` there, in that order. A rule set
lives once, however many pages use it.

The repository contains no generated file. A post has no page in `pages/blog/`,
a hand-written page holds two places for the frame and, where it needs styles of its own, one for them, and `index.html` holds two empty markers in place of its button. To see
the site, build it and open `_site/`. GitHub Pages deploys the build output
(`.github/workflows/deploy.yml`).

## A new post

```bash
npm run new:post -- my-post --title "My Post" --lang en --image ~/Pictures/hero.png
```

writes the record `content/posts/my-post.json`, the body `content/posts/my-post.html`
and, from the image, the hero `images/blog/linkedin/my-post.png` with its thumbnail.
Nothing is overwritten: if one of these files exists, the command writes nothing.
`--lang` (default `en`), `--series` (`ralf` or `elfi`, default `ralf`) and `--image` are optional.

What only the author knows stands there as `TODO(new:post)`: description, alt
text, the body, the tags (from `data/tags.json`), and the image where none was
given. `npm run validate` and the build refuse a post that still carries one.
A post has no comments file until its first comment.

A pull request that only adds or edits posts gets the label `post`. CI then
refuses any deletion and any file outside of `content/posts/`, `content/comments/`,
raster images under `images/blog/`, `data/tags.json` and `pages/elfi.html`
(`tests/invariants/post-scope.mjs`).
The rules for agents are in `CLAUDE.md`, the steps in `.claude/skills/add-post/`.

A post of Elfi's Corner (`--series elfi`) has a slug that begins with `elfi-`; its
image goes to `images/blog/elfi/`, without thumbnail. `pages/elfi.html` is
written by hand: link the new post there.

## Golden master

Rule: **nothing disappears undeclared.** Compared with a recorded state, added
pages, text, links and images are fine. Whatever the recorded state had and the
new one lacks fails.

What is compared, per page:

| Category | Content |
|---|---|
| `mainText` | text inside `<main>`, one line per block; code blocks keep their whitespace |
| `frameText` | text outside `<main>` (navigation, footer) |
| `links` | targets of all links |
| `images` | image sources with their alt text |
| `labels` | `aria-label`, `title`, `placeholder` |
| `assets` | scripts, stylesheets, iframes, custom elements |
| `meta` | title, language, meta tags, canonical, JSON-LD |

And across the site: `page` (a page is gone), `file` (any other file is gone or
empty), `entries` (an address dropped from `sitemap.xml` or the feed).

Not compared: markup and structure (a heading that becomes a paragraph keeps
its text and passes), the order of lines, whitespace between tags, the content
of non-HTML files beyond the above, and files in dot directories.

**When it blocks.** The comparison runs on every pull request. It fails only
for a *structural* change: one that touches tooling (`scripts/`, `js/`, `content/styles/`,
`tests/`, workflows, `package.json`) or more than five existing pages. That is
where content gets lost unnoticed. A pull request that edits a post is shown
its losses but passes — the loss is the edit, and the diff shows it.

**Declaring an intended loss.** In the description of the pull request or in a
commit message, with a reason:

```
Golden-Expect: pages/** frameText footer unified (#227)
Golden-Expect: data/discussions.json file comments are static now (#256)
```

Format: `<page glob> [<category>] <reason>`. Without a category the declaration
covers every loss on the matching pages — name one when the glob is wide.

**Locally.** The record is not committed; the reference is a git revision.

```bash
git worktree add --detach ../base origin/main
ln -s "$PWD/node_modules" ../base/node_modules
node ../base/scripts/build-site.mjs --out ../base-site
npm run golden:record -- ../base-site .tmp/golden/base.json
npm run build:site
npm run golden:compare -- .tmp/golden/base.json _site
```

Both sides are built sites. Keep the worktree outside the repository, or the
build will read it as pages.

**Screenshots** are a tool for the eye, not a gate. Label a pull request
`visual-diff` to get base and head screenshots plus a pixel diff as an artefact,
or run it yourself:

```bash
npm run golden:screenshots -- shoot ../base-site .tmp/shots/base
npm run golden:screenshots -- shoot _site .tmp/shots/head
npm run golden:screenshots -- diff .tmp/shots/base .tmp/shots/head .tmp/shots/diff
```
