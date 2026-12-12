# rdmueller.github.io

The personal website of Ralf D. Müller: <https://rdmueller.github.io/>. A static site on GitHub Pages, built by its own Node scripts.

The repository holds sources only. The build writes the site to `_site/`; a merge to `main` deploys it.

## Start

You need Node 22, and Python 3 to look at the result.

```bash
npm ci
```

The checks open pages in a browser. Install it once:

```bash
npx playwright install chromium
```

```bash
npm run build:site
```

```bash
python3 -m http.server --directory _site 8000
```

Then open <http://localhost:8000/>.

## Add a blog post

Work on a branch: `main` is production.

1. Create the post's files. The slug is the address of the post and never changes: small letters, digits, hyphens. The title has at most 120 characters.

   ```bash
   npm run new:post -- my-slug --title "My title" --lang en --image path/to/hero.png
   ```

   The command copies the image to `images/blog/` and says where. For Elfi's Corner add `--series elfi`; the slug begins with `elfi-`.

2. Fill in `content/posts/my-slug.json`. Replace every `TODO(new:post)`: the description (50 to 320 characters, in the language of the post) and the alt text of the image. Add one to three tags from `data/tags.json`. More fields, such as `subtitle` or `linkedin`: `content/schemas/post.schema.json`.
3. Write the text in `content/posts/my-slug.html`, as paragraphs inside `<div class="article-content">`. No `<h1>`: the build adds the title, the image, the menu and the footer.
4. An Elfi post appears only on `pages/elfi.html`: add a card there, like the ones it has, that points to `blog/elfi-my-slug.html`.
5. Run `npm run build:site` and open <http://localhost:8000/pages/blog/my-slug.html>.
6. Run the checks (below), commit, and open a pull request with the label `post`. With that label CI accepts only the files of a post — record, text, images under `images/blog/`, and if needed `data/tags.json` or `pages/elfi.html` — and no deletion.

## Add a talk

Add an entry to `data/talks.json` (fields: `content/schemas/talk.schema.json`; `title`, `date` and `type` are required). A conference with a logo is an entry in `data/conferences.json`. The build fills the list of `pages/talks.html` and the conference cards of the home page.

## Add a publication, or change a page

Publications are part of `index.html`. The other pages are in `pages/`; `pages/blog.html` and the posts under `pages/blog/` come from the build, do not write them. A page marks where the build puts the frame of the site, each alone on its line, menu bar and footer both or none:

```html
<!-- site:navbar -->
<!-- site:footer -->
<!-- site:style <name> -->
```

The menu has one source: `scripts/nav-snippet.html`. `<name>` is a file in `content/styles/`. The style sheet of the whole site lies in parts in `content/styles/site/`; the build joins them in the order of their names and writes `css/style.min.css`.

## Check before you push

```bash
npm test && npm run validate && npm run check
```

- `npm test`: the unit and browser tests.
- `npm run validate`: the content against its schemas.
- `npm run check`: builds the site and checks it against the invariants (legal links, no third-party hosts, metadata, budgets, links, …). `tests/README.md` lists them.

CI runs these checks on every pull request, plus the host check in a browser (`npm run check:hosts`), Lighthouse, and a comparison with the site as it is on `main` (golden master).

## Where things are

| What | Where |
|---|---|
| Posts | `content/posts/<slug>.json` (record) and `<slug>.html` (text) |
| Character comments under posts | `content/comments/<slug>.json` |
| Talks, conferences, tags, characters | `data/` |
| Hand-written pages | `index.html`, `pages/`, `dark-factory/` |
| Images | originals in `images/`; the build makes smaller WebP variants |
| Build | `scripts/build-site.mjs`, its stages in `scripts/site/` |
| Tests and invariants | `tests/` |
| Architecture (arc42) | `docs/arc42/arc42.adoc`; `./dtcw local generateHTML` builds it into `build/docs/` (Java 17) |
| Decisions (ADRs) | `docs/adr/` |
| Rules for coding agents | `CLAUDE.md` |

## Rights

Unless marked otherwise, the texts and images of this site are © Ralf D. Müller, all rights reserved. Some photos name their author in the footer of the page; conference logos and magazine covers belong to their owners. The Inter font (`fonts/LICENSE-Inter.txt`) and `js/talkitover.js` (MIT) carry their own licences. The code that builds and checks the site (`scripts/`, `tests/`, `.github/`, the configuration files in the root folder) is under the MIT licence (`LICENSE`).
