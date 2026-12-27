# DDIA study notes

Cheat sheets, diagrams and self-tests for *Designing Data-Intensive Applications*, 2nd edition (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). Published with GitHub Pages: <https://byte-ish.github.io/ddia-study/>.

Unofficial study notes, written in their own words. Read the book: <https://dataintensive.net/>.

## Structure

| Path | What it is |
| --- | --- |
| `index.md` | Home page: the list of chapters |
| `chapters/NN-<name>.md` | One cheat sheet per book chapter, diagrams drawn inline as SVG |
| `_layouts/default.html`, `assets/css/style.css` | Page layout and styling (light theme only) |
| `_includes/chapter-nav.html` | Previous / next links between chapter pages |
| `assets/js/study.js` | Self-test mode, "On this page" menu and back-to-top on chapter pages |
| `assets/js/columns.js` | Which table columns are answers, blurred by the self-test |

## Adding a chapter

1. Create `chapters/NN-<name>.md` with this front matter:
   ```yaml
   ---
   layout: default
   title: "Chapter N: <title>"
   permalink: /<short-name>/
   chapter: N
   nav_title: <Short name>
   ---
   ```
2. Follow the Chapter 1 page shape: lead, `* TOC {:toc}`, numbered sections tagged `{: .era-N}`, tables whose answer columns use headers listed in `columns.js`, a `.hook` box per section, optional `.interview` boxes, then "Commonly confused", "Test yourself" and "Where this chapter points next".
3. Write everything in your own words from the book; don't copy its text or figures. Check every outside link responds before publishing.
4. Add or update the chapter's card on `index.md` (all 14 chapters are published).

## Licence

Notes and diagrams: CC BY-NC 4.0 (`LICENSE-CONTENT.md`). Site code: MIT (`LICENSE`).
