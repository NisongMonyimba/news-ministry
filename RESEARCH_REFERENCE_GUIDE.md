# Research reference guide

`researchReferences` is an optional array on a publication. Each item needs `approved: true`, a `type`, and a verified `title`. Supported types are `biblical`, `book`, `article`, `historical-document`, `commentary`, `lexicon`, `dictionary`, and `external-resource`. Biblical items also require a valid `reference` and are kept distinct from external scholarly citations.

Optional verified fields include `author`, `date`, `publisher`, `doi`, `isbn`, `url`, `accessed`, and `editorialNote`. An HTTPS source URL is required when a URL is supplied. Unknown fields, invalid metadata types, and private paths are rejected. No missing author, date, publisher, credential, or quotation is inferred. Existing approved reference lists inside publication HTML remain unchanged. For a citation tied to a specific source file, `sourceCitations` can name `sourceField`, `referenceIndex`, and `locator`; the source field must be present in that edition. Approved biblical citations enter the Scripture index with citation provenance. Other citations do not create Scripture relationships.

Example structure only:

```json
{
  "researchReferences": [
    {"type": "book", "approved": true, "title": "[verified title]", "author": "[verified author]"}
  ],
  "sourceCitations": [
    {"sourceField": "essay", "referenceIndex": 0, "locator": "[approved section or page locator]"}
  ]
}
```

Review all supplied facts against the actual source before setting approval. Run `npm run publish -- research-references-validate` and inspect the rendered edition. The CLI checks structure and safety; it cannot verify scholarly accuracy.
