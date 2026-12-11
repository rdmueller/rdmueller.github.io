---
name: add-post
description: Add a blog post to the site. Use when asked to add, write or publish a post or article for Ralf's Corner or Elfi's Corner.
---

# Add a post

Never copy an existing post. Follow these steps.

1. **Scaffold.**

   ```bash
   npm run new:post -- <slug> --title "<title>" --lang <de|en> --image <path to hero image>
   ```

   - Slug: small letters, digits, hyphens. It is the address and never changes.
   - Elfi's Corner: add `--series elfi`; the slug begins with `elfi-`.
   - The title has at most 120 characters.
   - No image yet? Ask the author for one before you scaffold: the command makes the thumbnail from it. Do not invent an image.

2. **Fill in the record** `content/posts/<slug>.json`. Replace every `TODO(new:post)`:
   - `description`: 50 to 320 characters, in the language of the post.
   - `imageAlt`: what the image shows.
   - `tags`: one to three names from `data/tags.json`. A new tag goes into that file first.
   - Optional: `subtitle`, `linkedin` (link to the LinkedIn post), `imageCaption`, `imageLink` (the hero links there, e.g. a video), `imageInArticle: false` (image in index and previews only).

3. **Write the body** `content/posts/<slug>.html`: paragraphs inside `<div class="article-content">`. No `<h1>`, no hero, no frame: the build adds them.

4. **Elfi only:** link the post in `pages/elfi.html`.

5. **Check.**

   ```bash
   npm test && npm run validate && npm run check
   ```

   Then look at `_site/pages/blog/<slug>.html`.

6. **Pull request** with the label `post`. It contains only the record, the body, raster images under `images/blog/` and, if needed, `data/tags.json` or `pages/elfi.html`. CI refuses anything else under that label, and any deletion.
