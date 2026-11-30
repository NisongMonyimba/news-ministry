# Generated file verification

`npm run build` generates `index.html`, `gospel.html`, `404.html`, `sitemap.xml`, `content/catalog.json`, `content/search-index.json`, `publications/.generated.json`, each approved `publications/<id>/index.html`, each collection page under `teachings/`, `bible-studies/`, `audio-sermons/`, `worship/`, `resources/`, `videos/`, `subscribe/`, and `about/`, plus five RSS and five Atom feeds under `feeds/`. A podcast feed is generated only after directory readiness passes. `npm run publish -- artwork` generates checked-in social PNGs for each approved publication. The audit checks all these public artifacts.

The build takes approved publication metadata and the locked text files as input. It does not read `.news-private/` in a public build. It rejects unpublished records placed in `content/publications/` and private references inside public metadata or article HTML.

After building and committing, run:

```sh
npm run build
npm test
python3 tools/verify-generated.py
```

The verifier checks the exact generated file set, including unexpected tracked or untracked files in every generated directory. It also checks that generated files are tracked, match the commit, and contain no tracked private staging paths. GitHub Actions performs the same commands on each pull request. During local editing, the verifier will report expected differences until the branch commit exists.
