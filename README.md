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
- `tests/`: standard-library checks for links, assets, metadata, content preservation, and project paths.

Run `npm run build` after approving publication metadata, then `npm test`. No package installation is needed. See [PUBLISHING_GUIDE.md](PUBLISHING_GUIDE.md) for exact commands and private staging, [GENERATED_FILE_VERIFICATION.md](GENERATED_FILE_VERIFICATION.md) for the output audit, and [SESSION_03_REPORT.md](SESSION_03_REPORT.md) for the design and implementation record.

GitHub Pages source: main branch, root directory. The canonical URLs target `NisongMonyimba/news-ministry`. See [AUDIT.md](AUDIT.md) for the production-readiness baseline.

The worship track is represented by its lyrics and arrangement only. No finished audio track, official contact address, donation account or YouTube channel was supplied. The original sermon audio and the expanded articles are explicitly distinguished. The Romans 8:2 teaching is marked upcoming, not a published sermon.
