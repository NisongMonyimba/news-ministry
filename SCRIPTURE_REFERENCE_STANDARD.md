# Scripture reference standard

NEWS uses a configurable 66-book Protestant ordering for navigation. This convention is an index, not a new theological declaration. The initial boundary dataset is derived from the 66 JSON files in [Arul John's Bible-kjv repository](https://github.com/aruljohn/Bible-kjv) at commit `a9aa4e55afbb3e095f57e4b14cd1f22c5ee8d7c9`. Its [MIT license](content/BIBLICAL_BOOKS_DATA_LICENSE.txt) is retained. Only book names, chapter counts, and per-chapter verse counts are included. No source Bible text is copied.

The registry is `content/biblical-books.json`. It records stable IDs, names, abbreviations, testament, order, and an array of verse counts. All 66 books, 1,189 chapters, and 31,102 counted verse positions are present in the pinned source. This is KJV-style versification. Numbering can differ in other translations and traditions. Editors must verify passages against the translation they actually cite. Future canon extensions can add registry entries and a new convention identifier after editorial and rights review.

Accepted input includes `Galatians 1:11-12`, `Gal 1:12`, `1 Cor. 13:1-3, 5-7`, `II John 1:1`, `John 3:16-4:2`, `Genesis 1`, and semicolon-separated full references. A comma after a verse continues the same chapter unless a new chapter is specified with a colon. Use semicolons between separate books or independent chapter references. Original written wording stays untouched. The normalized result contains a stable book ID and inclusive ordinal ranges for overlap search.

The parser rejects unknown or ambiguous books, invalid chapters, out-of-bound verses, reversed ranges, and malformed syntax. It never silently changes an editorial declaration. Extraction from approved HTML is advisory and records the source file, line, and byte offset. Detection does not promote a passage to an approved relationship.

CLI: `npm run publish -- scripture-validate "Gal 1:12"` and `npm run publish -- books-validate`.
