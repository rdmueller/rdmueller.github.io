# rdmueller.github.io

The personal website of Ralf D. Müller: <https://rdmueller.github.io/>. A static site on GitHub Pages, built by its own Node scripts.

The repository holds sources only. The build writes the site to `_site/`; a merge to `main` deploys it.

## Start

You need Node 22.

```bash
npm ci
```

```bash
npm run build:site
```

```bash
python3 -m http.server --directory _site 8000
```

Then open <http://localhost:8000/>.

## Add a blog post

1. Scaffold the post. The slug is its address and never changes.

   ```bash
   npm run new:post -- my-slug --title "My title" --lang en --image path/to/hero.png
   ```

   For Elfi's Corner add `--series elfi`; the slug begins with `elfi-`.

2. Fill in `content/posts/my-slug.json`: replace every `TODO(new:post)` (description, alt text of the image, one to three tags from `data/tags.json`).
3. Write the text in `content/posts/my-slug.html`, as paragraphs inside `<div class="article-content">`. The build adds the title, the image, the menu and the footer.
4. An Elfi post: link it in `pages/elfi.html`.
5. Build and look at `_site/pages/blog/my-slug.html`.
6. Run the checks (below), open a pull request with the label `post`.

## Add a talk

Add an entry to `data/talks.json` (fields: `content/schemas/talk.schema.json`; `title`, `date` and `type` are required). A conference with a logo is an entry in `data/conferences.json`. The build writes the talks page and the conference cards of the home page.

## Add a publication, or change a page

Publications are part of `index.html`. The other pages are in `pages/`. A page marks where the build puts the frame of the site, each alone on its line:

```html
<!-- site:navbar -->
<!-- site:footer -->
<!-- site:style <name> -->
```

The menu has one source: `scripts/nav-snippet.html`. Shared styles are in `content/styles/`; after a change to `css/style.css` run `npm run build:css`.

## Check before you push

```bash
npm test && npm run validate && npm run check
```

- `npm test`: the unit and browser tests.
- `npm run validate`: the content against its schemas.
- `npm run check`: builds the site and holds it against the invariants (legal links, no foreign hosts, metadata, budgets, links, …). `tests/README.md` lists them.

CI runs the same on every pull request, plus Lighthouse and a comparison with the site as it is on `main` (golden master).

## Where things are

| What | Where |
|---|---|
| Posts | `content/posts/<slug>.json` (record) and `<slug>.html` (text) |
| Comments of the characters | `content/comments/<slug>.json` |
| Talks, conferences, tags, characters | `data/` |
| Hand-written pages | `index.html`, `pages/`, `dark-factory/` |
| Images | originals in `images/`; the build makes the lighter variants |
| Build | `scripts/build-site.mjs`, its stages in `scripts/site/` |
| Tests and invariants | `tests/` |
| Decisions (ADRs) | `docs/adr/` |
| Rules for coding agents | `CLAUDE.md` |

## Rights

The texts and images of this site are © Ralf D. Müller, all rights reserved. `js/talkitover.js` carries its own MIT notice. The licence of the build scripts is not decided yet (issue #231).
