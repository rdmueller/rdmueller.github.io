# rdmueller.github.io

Personal website of Ralf D. Müller. Static, on GitHub Pages, built by its own Node scripts (ADR-003).

## Rules

1. **Static first.** What a reader needs is in the HTML. JavaScript only enhances.
2. **The repository holds sources only.** `npm run build:site` writes the site to `_site/`. Never commit a generated page.
3. **Never copy a page or a post.** A post starts with `npm run new:post` (skill `add-post`). A page takes its frame from places, each alone on its line: `<!-- site:navbar -->` and `<!-- site:footer -->` (both or none), `<!-- site:style <name> -->`.
4. **One source per fact.** Menu: `scripts/nav-snippet.html` (German label and `data-en`). Tags: `data/tags.json`. Talks: `data/talks.json`. Shared styles: `content/styles/` (the style sheet of the site: `content/styles/site/`).
5. **Run the checks before you push:**

   ```bash
   npm test && npm run validate && npm run check
   ```

6. **No external hosts on page load.** Fonts, scripts and images are served from this site (INV-03). The exceptions are listed in `tests/invariants/allowed-hosts.json`.
7. **Main is production.** Work on a branch, open a pull request; a merge deploys.

## Where things are

| What | Where |
|---|---|
| Posts | `content/posts/<slug>.json` (record) + `<slug>.html` (body) |
| Comments | `content/comments/<slug>.json` |
| Content model | `content/schemas/`, `docs/adr/ADR-001-content-model.adoc` |
| Build | `scripts/build-site.mjs`, stages in `scripts/site/` |
| Checks, invariants, golden master | `tests/README.md` |
| Images | originals in `images/`; the build makes the variants (`scripts/site/images.mjs`, ADR-004) |
| Decisions | `docs/adr/` |

## Conventions

- English posts have English descriptions; German posts German ones.
- Elfi's Corner is its own area: series `elfi`, slug `elfi-…`, linked by hand in `pages/elfi.html`.
- Commits follow Conventional Commits and name the issue.
- The style sheet of the site lies in parts in `content/styles/site/`; the build joins them in the order of their names and writes `css/style.min.css`. Colours are tokens in `01-tokens.css`.
