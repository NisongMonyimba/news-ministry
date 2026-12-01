# Personal study privacy

Bookmarks, read markers, saved Scripture references, and personal notes use browser `localStorage` under `news-personal-study-v1`. No account or backend is required. The study tools export the data as a local JSON download, remove individual bookmarks and references, and can remove all stored NEWS study information from that browser. Stored values are checked before they are shown. Invalid entries are ignored.

Data does not automatically sync across devices and can disappear when browser data is cleared, private browsing ends, or the browser removes site storage. Storage can be unavailable or full, in which case changes cannot be saved. A person with access to the same browser profile may see it. Avoid writing sensitive notes on a shared device. Keep an exported copy if the notes matter to you.

The research interface fetches only same-origin static JSON. It does not send notes or saved references to a service. Optional aggregate analytics does not receive note text, saved passages, Scripture search terms, or browser storage contents. Analytics remains disabled in the current configuration.
