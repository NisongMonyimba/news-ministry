# NEWS optional analytics guide

External analytics are disabled by default in `content/analytics.json`. The default build loads no analytics script and sends no analytics requests. There are no invented traffic figures.

To enable measurement later, the ministry must first approve a provider and a verified HTTPS aggregate event endpoint. Set `enabled` to `true` and put the endpoint URL in `content/analytics.json`, then build and inspect network requests. The endpoint must accept CORS JSON POST requests. The client sends one of `publication_view`, `collection_view`, `download`, `audio_play`, `search`, `share`, or `video_click`, plus a publication or collection ID where relevant. It sends no search term, full URL, query string, cookies, persistent identifier, email address or draft event. Audio playback counts its first play per page load. The endpoint must aggregate events and discard or anonymize IP addresses and raw request logs.

Provider selection, a data processing agreement where applicable, privacy notice, retention policy and consent analysis are manual governance steps. An event on a publication can reveal interest in religious content if a provider ties it to a person. Choose a provider that does not retain such links and do not enable this feature until privacy controls are reviewed. GitHub Pages cannot host a private aggregation endpoint itself and cannot control a third-party provider's server logs.

Run `npm run build`, inspect the network panel at a publication and collection page, and run `npm test` after any configuration change. Never instrument local draft previews. No external analytics activation is part of this branch.
