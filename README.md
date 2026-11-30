# NEWS | Nazarite Early World Synagogue

Static ministry publishing website for GitHub Pages. No backend or paid hosting is required.

- `index.html`: ministry home with a featured teaching excerpt, published resources, Scripture topics, collection links, original recording, worship lyrics, approved upcoming announcement, and vision.
- `gospel.html`: second message, complete study from the supplied PDF, original sermon, PDF, downloadable infographic and research references.
- `teachings/`, `bible-studies/`, `audio-sermons/`, `worship/`, `resources/`, `about/`: permanent collection pages. `resources/` has client-side search and combinable filters.
- `content/publications/`: publication metadata and approved text, with generated permanent pages under `publications/`.
- `content/catalog.json`: generated public library catalog.
- `content/search-index.json`: generated index of approved public text and metadata. Drafts are excluded.
- `assets/`: original ministry media, including both sermon recordings and the PDF.
- `styles.css`, `script.js`: responsive layout and interactions.
- `tools/build.mjs`: generates pages, cards, collection pages, search index, and sitemap from approved publication records.
- `tools/publish.mjs`: local draft, validation, media, readiness, preview, and build commands.
- `feeds/`: generated RSS and Atom feeds for all resources and four collections.
- `subscribe/`: public feed reader guide and subscription links.
- `social-art/`: generated PNG artwork for approved publications.
- `content/analytics.json`: optional aggregate analytics, disabled by default.
- `tests/`: standard-library checks for links, assets, metadata, content preservation, and project paths.

Run `npm run build` after approving publication metadata, then `npm test`. No package installation is needed for the build or website. See [PUBLISHING_GUIDE.md](PUBLISHING_GUIDE.md) for publishing, [DISTRIBUTION_GUIDE.md](DISTRIBUTION_GUIDE.md) for feeds and packages, [SEO_GUIDE.md](SEO_GUIDE.md) for search console setup, [PODCAST_GUIDE.md](PODCAST_GUIDE.md) for podcast readiness, [SOCIAL_MEDIA_GUIDE.md](SOCIAL_MEDIA_GUIDE.md) for sharing artwork, [ANALYTICS_GUIDE.md](ANALYTICS_GUIDE.md) for optional measurement, and [SESSION_04_REPORT.md](SESSION_04_REPORT.md) for this implementation record.

GitHub Pages source: main branch, root directory. The canonical URLs target `NisongMonyimba/news-ministry`. See [AUDIT.md](AUDIT.md) for the production-readiness baseline.

The worship track is represented by its lyrics and arrangement only. No finished audio track, official contact address, donation account or YouTube channel was supplied. The original sermon audio and the expanded articles are explicitly distinguished. The Romans 8:2 teaching is marked upcoming, not a published sermon.
