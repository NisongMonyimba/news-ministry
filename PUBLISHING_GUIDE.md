# NEWS publishing guide

For distribution checks, feeds, social artwork and private caption packages, see [DISTRIBUTION_GUIDE.md](DISTRIBUTION_GUIDE.md). New approved publications should run `npm run publish -- artwork` before `npm run build` so their Open Graph image can use the generated landscape PNG. The artwork command needs Pillow locally; the website and build do not.

This repository publishes static pages on GitHub Pages. Local commands never push or deploy. Ministry reviewers approve each source and a pull request before new material appears online.

## Publication files and fields

Each public publication has `content/publications/<id>/publication.json` and optional small HTML files in the same directory. The build writes `publications/<id>/index.html`. Media remains in `assets/` and is referenced by path, without copying large files. A reusable draft record is in `content/publications/TEMPLATE/publication.example.json`.

Required fields: `id`, `number`, `kind`, `title`, `summary`, `status`, `approved`, and `url`. A published entry also needs approved `writtenMessage`, `essay`, `lyrics`, or `transcription`. IDs and URLs are permanent. Use `message-003`, `song-002`, `study-001`, or `video-001` and a matching `MESSAGE 003` style number.

Optional fields: `subtitle`, `speaker`, `recordedAt`, `publishedAt`, `primaryScripture`, `additionalScriptures`, `categories`, `topics`, `artwork`, `audio`, `recordingClassification`, `transcription`, `writtenMessage`, `essay`, `pdf`, `infographic`, `thumbnail`, `youtube`, `lyrics`, `worshipAudio`, `reflectionQuestions`, `related`, `sourceNote`, `label`, `action`, and `legacyUrl`. Use `excerpt`, `complete_sermon`, or `unknown` for recording classification only when supported by review. Dates use `YYYY-MM-DD` only when known. Scripture references use a form such as `Galatians 1:11-12`. Omit unknown fields. Optional sections appear only when supplied resources exist.

Example format, not a NEWS sermon:

```json
{
  "id": "message-003",
  "number": "MESSAGE 003",
  "kind": "sermon",
  "title": "Approved title",
  "summary": "Approved summary",
  "status": "published",
  "approved": true,
  "url": "publications/message-003/",
  "primaryScripture": "Romans 8:2",
  "categories": ["Christian message"],
  "topics": ["Scripture"],
  "writtenMessage": "content/publications/message-003/written.html",
  "audio": ["assets/message-003.mp3"],
  "sourceNote": "Original recording and separately approved edited message."
}
```

## States and private staging

The states are `draft`, `under_review`, `approved`, `published`, and `archived`. Only `published` with `approved: true` enters the public build. Approval is explicit. A draft preview is written to ignored `preview/` and never enters the public build. `.news-private/` and `content/drafts/` are ignored by Git. Keep WhatsApp exports, private transcripts, personal data, and review notes there or in another private location. Never use `git add -f` on these paths. Review `git status` before committing.

```sh
npm run publish -- create message-003
npm run publish -- list
npm run publish -- validate message-003
npm run publish -- media message-003
npm run publish -- readiness message-003
npm run publish -- preview message-003
```

Edit `.news-private/message-003.json` during private work. Store working text and media outside tracked paths. After review, move only public-ready HTML and media into `content/publications/message-003/` and `assets/`, update the metadata paths, set `approved: true` and `status: "published"`. The public directory contains published records only. To archive, move the full source directory out of the public repository in a reviewed change; the build removes its generated page. Plan a reviewed notice or redirect separately if an old link must continue working.

```sh
npm run publish -- validate
npm run publish -- readiness message-003
npm run publish -- build
npm test
npm run publish -- preview message-003
git status --short
```

Preview serves `http://127.0.0.1:8000/news-ministry/preview/message-003/` on the local machine only. The preview server allows the site, published pages, tracked public assets, the selected preview page, and media named by that draft. It does not expose other private text, drafts, repository files, or Git metadata. Stop with Ctrl+C. Inspect the page and its media, then commit source and generated files on a branch and request review. The tools never deploy.

Public publication text must be within its own `content/publications/<id>/` directory. Public media must be in `assets/`. The build checks resolved paths and rejects private references in metadata and HTML, including links to private files. Draft previews may read text and media from `.news-private/` or `content/drafts/` for the selected draft. The GitHub Actions check rebuilds and verifies the exact generated publication pages, catalog, sitemap, tracked state, and private file exclusions.

## Collection and search output

The build derives the Teachings, Bible Studies, Audio Sermons, Worship, and Resources collections from `status: "published"` records with `approved: true`. About NEWS is a permanent ministry page with links to the approved catalog. A publication may belong to more than one collection when its metadata and available media justify it. For example, a Bible study with an original sermon recording appears in Bible Studies and Audio Sermons. No source file or media file is copied.

`content/search-index.json` contains published metadata and searchable plain text extracted from approved `writtenMessage`, `essay`, `lyrics`, and `transcription` files. It is public. Never put private details into an approved source file. Titles, publication numbers, Scripture references, topics, categories, summaries, and publication types are searchable. The library filters for resource type, Scripture book, topic, category, and available audio, PDF, or video. An availability choice appears only when published metadata contains it. Query parameters preserve search and filter selections for sharing.

The preview server accepts requests only on `127.0.0.1` with a matching `Host` header and port. A different host receives HTTP 400. Preview also serves the published collection and search output, but never adds draft text to public output. Its selected draft media remains available only through the private local preview.

After `npm run publish -- build`, run `npm test` and inspect `git status --short`. After committing, run `python3 tools/verify-generated.py` to check that every generated artifact is tracked and byte-for-byte identical to the build. See [GENERATED_FILE_VERIFICATION.md](GENERATED_FILE_VERIFICATION.md).

## Preparing resources

- **Sermons:** Preserve the original recording. Add `transcription` only for a checked verbatim text. Put a separately approved edited message in `writtenMessage` and explain the distinction in `sourceNote`.
- **Bible study essays:** Put reviewed HTML in `essay`. Preserve quotations and reference lists. Use `additionalScriptures` only for verified references. Add approved `reflectionQuestions` if desired.
- **Audio:** Use `audio` for original speech and `worshipAudio` for a finished song. MP3, Ogg, M4A, and WAV are accepted. Retain the raw original privately.
- **PDFs and infographics:** Put approved files in `assets/` and set `pdf` and `infographic`. The build validates paths and types.
- **YouTube videos:** Set `youtube` to the actual public watch URL. `thumbnail` is optional and does not imply a video exists.
- **Worship songs:** Put approved lyrics in `lyrics`. Add `worshipAudio` only when an approved recording exists.

For a new WhatsApp sermon, export the recording to private storage and note the real date if known. Listen to it, transcribe it faithfully, and compare the text with the audio. Prepare any edited message or expanded study as a separate document. A ministry reviewer approves the public text, Scripture references, artwork, and media. No tool automatically rewrites theology. Unknown dates, speakers, or media remain omitted.

## Existing material

MESSAGE 001, MESSAGE 002, and SONG 001 have permanent generated pages. `index.html#message`, `index.html#worship`, and `gospel.html` still work. The Romans 8:2 teaser is an approved public announcement in `content/announcements/upcoming-teaching.json`, with no teaching page or recording. The existing text, lyrics, and PDF are protected by fingerprints and tests. A correction requires an authorized source change and an explicit update to the integrity lock after review.

## Scripture research editions

Use the approved Scripture fields, topic registry, guide template, and research reference structure described in `SCRIPTURE_RESEARCH_GUIDE.md`. Run `npm run publish -- research-readiness` after a build. Detected references are advisory and require editorial review. The Bible translation policy applies to every new quotation.
