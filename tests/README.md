# Checks

Everything here runs against the site as it is served — today the repository
root, later the build output.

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
- A new invariant gets its first baseline once: `npm run check -- --init INV-xx`.
  There is no flag that accepts new violations of an existing invariant.

| ID | Invariant |
|---|---|
| INV-02 | Every page links to Impressum and Datenschutz |

## Golden master

Rule: **nothing disappears undeclared.** Compared with a recorded state, added
pages, text, links and images are fine. Whatever the recorded state had and the
new one lacks — a paragraph, a link, an image, a meta value, a file — fails.

The record is not committed; the reference is a git revision. CI records the
base of the pull request and compares the pull request against it. Locally:

```bash
git worktree add --detach ../base origin/main
npm run golden:record -- ../base          # writes .tmp/golden/base.json
npm run golden:compare -- .tmp/golden/base.json
```

A loss that is intended is declared in a commit message of the pull request,
with a reason:

```
Golden-Expect: pages/** frameText footer unified (#227)
Golden-Expect: pages/blog/my-post.html typo fixed
```

Format: `<page glob> [<category>] <reason>`. Categories: `mainText`,
`frameText`, `links`, `images`, `meta`, `page`, `file`. Locally the same goes
through `--expect "<declaration>"`.

Screenshots are a tool for the eye, not a gate. Label a pull request
`visual-diff` to get base and head screenshots plus a pixel diff as an artefact,
or run it yourself:

```bash
npm run golden:screenshots -- shoot . .tmp/shots/head
npm run golden:screenshots -- diff .tmp/shots/base .tmp/shots/head .tmp/shots/diff
```
