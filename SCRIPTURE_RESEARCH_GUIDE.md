# NEWS Scripture research system

## Architecture

The approved source of publication truth remains `content/publications/*/publication.json`. Private drafts remain in `.news-private` and are excluded from public builds. `tools/scripture.mjs` parses and validates references against `content/biblical-books.json`. `tools/research.mjs` builds the Scripture index, topic index, related-publication data, reference landing pages, and personal study page. `tools/build.mjs` integrates those artifacts with permanent editions, search, and the sitemap. The browser reads static JSON from the same site. GitHub Pages remains the only hosting requirement.

`content/scripture-index.json` stores declared primary, additional, supporting, discussed, approved quote, study guide supporting, and biblical research citation relationships separately from detected mentions in approved HTML. Each relationship retains its source and approval status. Detected mentions retain source file, line, and offset and require editorial verification. A detected mention is not an approved theological annotation. Shared Scripture, topic, category, and book relationships are labeled as mechanical discovery; explicit publication relationships rank first. An indexed reference never implies NEWS endorses all interpretations of a passage.

`content/topics.json` was initialized only from the five topic names on existing approved publications. Names and optional descriptions, parent relationships, Scripture, and related publication IDs require explicit approval. The registry accepts only those public fields and rejects private paths and symbolic links. The current registry does not assert new doctrine. Topic landing pages exist only for topics with published resources. Book landing pages exist only for books with declared references; the Explorer lists empty books without creating empty indexable pages.

## Publication fields and editorial workflow

Use `primaryScripture` for the main approved passage, `additionalScriptures` for declared additional references, `supportingScriptures` for ministry-approved supporting relationships, and `discussedScriptures` for passages explicitly discussed by the ministry. Do not promote automatically detected mentions without editorial review. The existing `related` array is editorial. `studyGuide`, `researchReferences`, `sourceCitations`, and `scriptureQuote` are covered in the companion authoring and rights guides.

Review source material and permissions, enter approved metadata, run validation, build, inspect the generated edition and indexes, and then review the Git diff. Do not put draft transcripts or research notes in public source directories. The upcoming Romans 8:2 announcement remains an announcement, not a completed indexed publication.

## Commands

```sh
npm run publish -- scripture-validate "Gal 1:12"
npm run publish -- books-validate
npm run publish -- topics-validate
npm run publish -- study-guides-validate
npm run publish -- research-references-validate
npm run publish -- related-inspect message-002
npm run publish -- scripture-index
npm run publish -- scripture-verify
npm run publish -- research-readiness
npm run publish -- research-artifacts-verify
npm run publish -- distribution-readiness
npm run build
npm test
```

`scripture-index` rebuilds all public output. `scripture-verify` compares the index to approved source records. `research-artifacts-verify` also checks committed generated files. The generated-file audit requires a committed build. See `SCRIPTURE_REFERENCE_STANDARD.md` for normalization and dataset provenance, `STUDY_GUIDE_AUTHORING.md` for guide structure, `RESEARCH_REFERENCE_GUIDE.md` for citations, `BIBLE_TRANSLATION_POLICY.md` for quotation rights, and `PERSONAL_STUDY_PRIVACY.md` for browser storage limitations.
