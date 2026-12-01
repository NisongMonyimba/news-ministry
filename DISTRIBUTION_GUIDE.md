# NEWS distribution guide

This repository publishes approved resources to GitHub Pages at `https://nisongmonyimba.github.io/news-ministry/`. The public build reads only `content/publications/<id>/publication.json` records with `status: published` and `approved: true`. Private drafts live under `.news-private/`, which is ignored by Git.

## Local workflow

```sh
npm run publish -- validate
npm run publish -- artwork
npm run build
npm run publish -- distribution-readiness
npm run publish -- package
npm run publish -- package-preview message-002
npm test
python3 tools/verify-generated.py
```

`artwork` needs the pinned Python Pillow version in `tools/artwork-requirements.txt`. The checked-in PNG files are served without Pillow or any runtime dependency. `python3 tools/social-art.py --check` regenerates artwork in memory and detects stale files after approved metadata or source art changes. Distribution packages are written under `.news-private/distribution/<id>/`. Each includes a JSON availability manifest and editorial caption drafts. Review every caption before posting. These packages and draft previews never belong in public paths.

The `distribution-readiness` audit checks SEO, JSON-LD, XML feeds, social artwork, sharing links and internal links. `npm run publish -- links` checks local files and fragments. `npm run publish -- endpoints` makes live HTTP requests after deployment to verify the public home, robots, sitemap and RSS endpoints. It is a diagnostic command, not an indexing request. The current production site will not expose new endpoints until this branch is reviewed and merged.

New resources use a stable ID and `publications/<id>/` URL. Run `npm run publish -- create message-003`, prepare approved source and media, then follow [PUBLISHING_GUIDE.md](PUBLISHING_GUIDE.md). Regenerate artwork after publication approval and before the build. Existing editions and the legacy `gospel.html` remain available. The legacy study declares the permanent MESSAGE 002 edition as its canonical target.

The subscription page is `subscribe/`. RSS feeds include undated approved resources without a `pubDate`. Atom requires an entry update instant, so records without a verified `publishedAtInstant` are omitted from Atom even if a calendar date is known. No midnight time is invented. Atom uses Nazarite Early World Synagogue (NEWS) as its approved institutional feed author. Atom feed-level `updated` is the actual UTC feed update time in `content/feed-config.json`, not a publication date. Update that value when approved feed content changes; keeping it explicit makes builds reproducible before and after a commit. Feed readers can follow the RSS or Atom URLs shown on the page. GitHub Pages serves XML with its standard MIME mapping; this repository cannot set per-file response headers on a project site.

No feed, package or CLI command submits content to an external service. Search engine accounts, podcast directories, social accounts, a YouTube channel and an analytics provider require separate authorization. GitHub Pages hosting remains free.

## Scripture research pages

The build adds the Scripture Explorer, active biblical book pages, active topic pages, and local personal study tools to the sitemap. Reference and topic collections link only to approved published editions. `npm run publish -- distribution-readiness` checks the research pages with the existing SEO, feed, artwork, and link audits. Personal study data stays in the visitor's browser and is absent from distribution packages.
