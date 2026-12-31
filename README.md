# [https://josephfus.co](https://josephfus.co)

The source for josephfus.co, built with [Jekyll](https://jekyllrb.com/).

# Development

```sh
bundle exec jekyll serve --config _config.yml,_config_dev.yml --drafts --livereload
```

A post starts in `_drafts/` with no date in its filename. It shows locally with `--drafts` and nowhere else. Moving it to `_posts/` as `YYYY-MM-DD-slug.md` publishes it.

GitHub labels in a post are an include: `{% include label.html name="[Area] CLI" color="FEF298" %}`, with `dark=true` for a dark color.

The forest at the foot of the page is drawn by `python3 script/build-tree.py`, which writes the `assets/images/tree-*.svg` drawings and `_includes/tree.html`.

The album under RiffPress plays in Riff's own player, at the foot of the page. `python3 script/build-riff.py` reads the player's markup, settings and module names off the demo Riff into `assets/riff/kit.json`; the styles and scripts load from the Riff itself. Each deploy runs it again, so the copy follows a Riff release.

A source cited in a post is linked where it is mentioned, followed by its Wayback Machine snapshot: `[title](url) ([archived](https://web.archive.org/web/…))`.

The site is also in Ukrainian, under `/uk/`. A page's translation is the same file in `uk/`, and a post's is the same filename in `_uk/`, each with `/uk` before its permalink. The words the layouts say are in `_data/strings.yml`; a project's Ukrainian sits beside its English in `_includes/projects.html`. A page links to its translation when one has been written.

An app's help and privacy pages are under `/apps/`, in a folder named for the app: `index.html`, `privacy/index.html` and `style.css`, copied as they stand from the app's own project, which keeps them in its `Store/site`. The app's store listing names both addresses, so they stay where they are. If one ever must move, its first address stays as a `redirect_to` page and joins the list in `tests/relics.spec.js`.

# Tests

```sh
npm ci && npx playwright install chromium
npm test
```

Playwright builds the site and checks what has broken before: the nav marking the wrong page, the margins leaving the title's baseline, paragraphs leaving the grid, Lately repeating itself, a clamped line showing through, the masthead stacking on a phone, a quotation leaning left, birds hanging under the far wire, old addresses that no longer answer, and an app's pages outside `/apps/` or without their pair. CI runs them on every pull request, and publishing waits for two of them: an app's pages in their place, and old addresses still answering.

# License

MIT
