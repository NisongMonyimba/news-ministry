# Session 05: Bible study and Scripture research system v1

## Baseline and scope

Work began from clean `main` at `7eb1fff075dfd03ddd4e30db461b99a3c0ed09d6`; remote `main` advertised the same SHA. The Session 03 and 04 reports, implementation report, audit, publication validator, build, search, feeds, generated-file audit, and private preview server were reviewed. The original 33 regression cases remain. Approved source fingerprints and original media remain in place. The branch is `feature/scripture-research-v1` and is for review, not merge.

## Implementation

The pinned MIT-licensed `aruljohn/Bible-kjv` source at `a9aa4e55afbb3e095f57e4b14cd1f22c5ee8d7c9` supplied book names and verse boundaries. NEWS stores only counts and identifiers, not translation text. The registry has 66 books, 1,189 chapters, and 31,102 counted verse positions. The 66-book Protestant order is a configurable indexing convention, not a doctrinal statement. Translation rights for new quotations remain a separate editorial gate.

The shared server and browser reference parser handles full names, common abbreviations, numbered books, chapters, chapter ranges, verses, multiple verse ranges, chapter-spanning ranges, and semicolon-separated references. Invalid books, chapters, verses, reversed ranges, empty references, malformed separators, and partial expressions are rejected. The index contains four editorially declared reference occurrences and 55 detected occurrences in approved source HTML. Detected occurrences include source location and need editorial review. The upcoming Romans 8:2 announcement is excluded from published-teaching indexes.

The build generates a Scripture Explorer, three biblical book pages with declared content, five active topic pages, a topic index, a personal study page, and JSON research indexes. The Explorer lists all 66 books with meaningful empty states but creates no empty book pages. The three book pages cover Acts, John, and Galatians. Publication editions show declared and detected references separately, link to the Explorer, and label why related publications appear. The library supports passage overlap, abbreviation searches, study-guide availability, citation metadata, and existing filters and URLs.

Study guide and research citation structures are validated but no guide or scholarly citation has been invented for current publications. The topic registry contains only the five existing approved labels. Browser-local bookmarks, read markers, saved references, notes, export, and erase controls add no account or backend. Optional analytics receives none of that data. The existing RSS, Atom, artwork, podcast readiness, distribution checks, private staging, preview server, and GitHub Pages hosting model remain intact.

## Verification

`npm run build`, `npm run publish -- research-readiness`, `npm run publish -- distribution-readiness`, `python3 tools/social-art.py --check`, and `npm test` pass. The test suite has 42 cases: all 40 previous cases plus parser parity and HTTP preview allowlist cases. Disposable fixtures cover future publications, topics, guide passages, biblical citations, malformed metadata, private exclusion, and stale page removal. The browser audit captured 64 actual Chromium screenshots through the secure preview server for eight routes at 320, 390, 430, 768, 820, 1024, 1440, and 1920 px. All had no horizontal overflow or JavaScript exceptions. Scripture search for `Gal 1:12` found one publication. Invalid Scripture queries were identified in both the Explorer and library. The mobile menu opened, closed with Escape, and restored focus. Bookmarks, notes, reference removal, malformed storage handling, and erase worked locally. No external network requests occurred. Representative mobile, tablet, and desktop screenshots were visually inspected. This is not a WCAG certification.

The generated-file audit covers 58 public outputs, including the research pages and JSON artifacts. The screenshot set is local review evidence under `/tmp/news-session05-final-browser`; it is not published.

## Final release hardening

The browser and server now import the same pure Scripture parser. The publication index includes approved study guide supporting passages and approved biblical citations with field provenance. Detection still requires editorial review. Topic JSON is emitted from approved fields only, and topic, book, and translation registries reject symbolic links. Research metadata validation rejects unknown fields, private paths, and invalid types. The local preview server derives book and topic routes from the approved public records and validated research manifest, serves current modules, feeds, subscriptions, video collection, and social artwork, and retains the exact loopback Host requirement.

Personal study entries are checked before rendering, individual saved resources and references can be removed, and failed browser storage operations do not throw. Optional analytics receives no Scripture terms or personal study data. The quality workflow verifies pushes to `feature/**`, runs research readiness and committed artifact checks, and uses Node 24 based checkout, Node setup, and Python setup actions. The earlier run warning identified Node 20 action versions. The reported runner version, 2.338.2, meets the v6 actions' minimum requirement of 2.327.1.

## Limits

The site contains no ministry-approved structured study guide, external research citation metadata, new Scripture quotation permission, or approved biblical book introduction. Detected references are not editorially approved theological relationships. KJV-style verse boundaries may differ from another translation's versification. There is no published Romans 8:2 teaching. Local notes do not sync and may be lost when browser data is cleared. GitHub Pages will show the branch changes only after review and merge.
