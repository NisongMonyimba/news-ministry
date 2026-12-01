# NEWS social sharing and artwork guide

Permanent publication pages offer WhatsApp, Facebook, Telegram, X, LinkedIn, email, native device sharing and copy link. The links use each service's supported share URL or `mailto:`. The native button falls back to copying the canonical URL. No social account profile URLs or tracking scripts are included.

Generate images after approval with `npm run publish -- artwork`. The deterministic Pillow template reads the approved title, number, primary Scripture reference and approved imagery. It retains the original artwork files and writes landscape Open Graph, square, portrait, WhatsApp and YouTube thumbnail PNGs under `social-art/<id>/`. A Scripture quotation graphic is generated only when `scriptureQuote` contains an approved exact quotation already in public source and a listed Scripture reference. The current records do not provide such a quotation, so no quotation graphic is generated. A YouTube thumbnail template does not imply that a video exists.

Review all generated images at full size before using them. `npm run publish -- social` checks dimensions, file signatures and share links. The 1200 by 630 landscape PNG is the Open Graph image on permanent editions. Images contain NEWS's approved crest or publication artwork, plum and magenta tones, gold accents and editorial type. Avoid adding unapproved photographs, scenes or text.

`npm run publish -- package` writes publication distribution drafts under `.news-private/distribution/`. The package includes approved source links and draft social, WhatsApp, email and YouTube descriptions. Edit and approve those drafts outside the public tree before posting. This tool does not publish to social platforms.
