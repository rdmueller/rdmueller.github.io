# Checks

Everything here runs against the site as it is served — today the repository
root, later the build output. Needs Node 22.

```bash
npm test          # unit tests of the checks themselves
npm run check     # site invariants, with ratchet baselines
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
| INV-02 | Every page links to Impressum and Datenschutz |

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
for a *structural* change: one that touches tooling (`scripts/`, `js/`, `css/`,
`tests/`, workflows, `package.json`) or more than five existing pages. That is
where content gets lost unnoticed. A pull request that edits a post is shown
its losses but passes — the loss is the edit, and the diff shows it.

**Declaring an intended loss.** In the description of the pull request or in a
commit message, with a reason:

```
Golden-Expect: pages/** frameText footer unified (#227)
Golden-Expect: data/comments.json file comments are static now (#256)
```

Format: `<page glob> [<category>] <reason>`. Without a category the declaration
covers every loss on the matching pages — name one when the glob is wide.

**Locally.** The record is not committed; the reference is a git revision.

```bash
git worktree add --detach ../base origin/main
npm run golden:record -- ../base          # writes .tmp/golden/base.json
npm run golden:compare -- .tmp/golden/base.json
```

Keep the worktree outside the repository, or the site's own generators will
read it as pages.

**Screenshots** are a tool for the eye, not a gate. Label a pull request
`visual-diff` to get base and head screenshots plus a pixel diff as an artefact,
or run it yourself:

```bash
npm run golden:screenshots -- shoot ../base .tmp/shots/base
npm run golden:screenshots -- shoot . .tmp/shots/head
npm run golden:screenshots -- diff .tmp/shots/base .tmp/shots/head .tmp/shots/diff
```
