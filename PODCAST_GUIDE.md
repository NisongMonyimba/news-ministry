# NEWS sermon podcast guide

`npm run publish -- podcast` currently exits with a readiness failure. MESSAGE 001 has a confirmed excerpt recording. The completeness of the MESSAGE 002 recording is unknown. No complete episode or approved podcast identity and artwork has been supplied. The build therefore does not publish `feeds/podcast.xml`. The sermon RSS feed at `feeds/sermons.rss.xml` is available for following existing audio-associated publications, but it is not a directory-ready podcast feed.

To prepare an approved podcast, create `content/podcast.json` with `approved: true`, an approved title, ministry description, language, category, explicit classification and artwork with `approved: true` under `assets/`. Directory artwork must be a verified 1400 to 3000 px square PNG or JPEG. Artwork paths and resolved symbolic links must remain within authorized public assets. Each episode record must have `podcastEpisode: true`, `recordingClassification: "complete_sermon"`, an approved `episodeDescription`, an actual `publishedAt` date and `publishedAtInstant` UTC timestamp, `explicit: true` or `false`, an original MP3 or AAC-in-M4A audio file under `assets/`, and `audioDuration` in `HH:MM:SS`. The CLI uses `ffprobe` to compare duration and artwork dimensions with the files. The generated enclosure length comes from the actual file size. The first audio file is the enclosure. Its MIME type follows its extension. Stable episode GUIDs use the permanent publication URL. A calendar date alone is insufficient for a podcast release timestamp; do not substitute midnight for an unknown time.

Run:

```sh
npm run publish -- validate
npm run publish -- podcast
npm run build
npm run publish -- feeds
```

Inspect `feeds/podcast.xml` and test the deployed feed, artwork and enclosure URLs with HTTP HEAD and byte-range requests before any directory submission. Apple's [RSS feed requirements](https://podcasters.apple.com/support/823-podcast-requirements), [audio requirements](https://podcasters.apple.com/support/893-audio-requirements) and [show artwork guidance](https://podcasters.apple.com/support/5514-show-cover-template) are the manual validation references. Local readiness does not claim directory acceptance. Directory submissions to Apple Podcasts, Spotify, YouTube Music or any other platform require account creation and explicit ministry authorization. Do not submit excerpts as complete episodes. Do not infer publication dates from file modification times or repository commits. A GitHub Pages project site also cannot customize feed response headers or offer private analytics for podcast subscribers.
