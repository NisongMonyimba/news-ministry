import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, base, escape as e, resourcePath } from './publications.mjs';

export const feedGroups = {
  all: ['All published NEWS resources', () => true],
  teachings: ['Christian teachings', p => p.kind === 'sermon' || p.categories?.includes('Christian message')],
  studies: ['Bible studies', p => p.categories?.includes('Bible study') || p.kind === 'publication'],
  sermons: ['Original sermon recordings', p => Boolean(p.audio?.length)],
  worship: ['Worship resources', p => p.kind === 'song' || p.categories?.includes('Worship')]
};
export const abs = path => new URL(path, base).href;
export const xml = e;
export const jsonLd = value => JSON.stringify(value).replaceAll('<', '\\u003c');
export const org = { '@type': 'Organization', '@id': abs('#organization'), name: 'Nazarite Early World Synagogue (NEWS)', url: base, logo: abs('assets/ministry-logo.webp') };
export function feedLinks(prefix = '', includePodcast = false) {
  return Object.entries(feedGroups).map(([key, [name]]) => `<link rel="alternate" type="application/rss+xml" title="NEWS ${e(name)} RSS" href="${prefix}feeds/${key}.rss.xml"><link rel="alternate" type="application/atom+xml" title="NEWS ${e(name)} Atom" href="${prefix}feeds/${key}.atom.xml">`).join('') + (includePodcast ? `<link rel="alternate" type="application/rss+xml" title="NEWS complete sermon podcast" href="${prefix}feeds/podcast.xml">` : '');
}
export function breadcrumb(paths) {
  return { '@type': 'BreadcrumbList', itemListElement: paths.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })) };
}
export function publicationSchema(p) {
  const url = abs(p.url), art = p.artwork || p.thumbnail;
  const main = { '@type': p.kind === 'song' ? 'MusicComposition' : 'Article', '@id': url + '#work', name: p.title, description: p.summary, url, mainEntityOfPage: url, publisher: { '@id': org['@id'] }, ...(p.kind !== 'song' ? { headline: p.title } : {}), ...(art ? { image: abs(art.path) } : {}), ...(p.primaryScripture ? { about: p.primaryScripture } : {}), ...(p.publishedAt ? { datePublished: p.publishedAt } : {}) };
  const graph = [org, main, breadcrumb([['Home', ''], ['Resources', 'resources/'], [p.title, p.url]])];
  if (p.audio?.length) graph.push({ '@type': 'AudioObject', name: `${p.title} original recording`, description: p.sourceNote || p.summary, contentUrl: abs(p.audio[0]), encodingFormat: mime(p.audio[0]), isPartOf: { '@id': main['@id'] } });
  if (p.youtube) graph.push({ '@type': 'VideoObject', name: p.title, description: p.videoDescription || p.summary, url: p.youtube, ...(p.thumbnail ? { thumbnailUrl: abs(p.thumbnail.path) } : {}), ...(p.videoDuration ? { duration: p.videoDuration } : {}), ...(p.videoPublishedAt ? { uploadDate: p.videoPublishedAt } : {}) });
  return { '@context': 'https://schema.org', '@graph': graph };
}
export function collectionSchema(name, title, summary, items) {
  return { '@context': 'https://schema.org', '@graph': [org, { '@type': name === 'about' ? 'WebPage' : 'CollectionPage', '@id': abs(name + '/'), name: title, description: summary, url: abs(name + '/'), ...(name !== 'about' ? { mainEntity: { '@type': 'ItemList', itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: abs(p.url) })) } } : {}) }, breadcrumb([['Home', ''], [title, name + '/']])] };
}
export function mime(path) { return path.endsWith('.ogg') ? 'audio/ogg' : path.endsWith('.m4a') ? 'audio/mp4' : path.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'; }
export function generateFeeds(records) {
  const dir = resolve(root, 'feeds'); mkdirSync(dir, { recursive: true });
  const { updatedAt: updated, author, authorApproved } = JSON.parse(readFileSync(resolve(root, 'content/feed-config.json'), 'utf8'));
  if (typeof updated !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(updated) || Number.isNaN(Date.parse(updated))) throw new Error('content/feed-config.json needs an actual UTC feed update timestamp.');
  if (authorApproved !== true || author !== org.name) throw new Error('Atom feeds require an explicitly approved NEWS institutional author.');
  for (const [key, [label, filter]] of Object.entries(feedGroups)) {
    const items = records.filter(filter);
    const description = `Approved ${label.toLowerCase()} from Nazarite Early World Synagogue (NEWS).`;
    const rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>NEWS: ${xml(label)}</title><link>${xml(base)}</link><description>${xml(description)}</description><language>en</language><atom:link href="${xml(abs(`feeds/${key}.rss.xml`))}" rel="self" type="application/rss+xml"/>${items.map(p => `<item><title>${xml(p.title)}</title><link>${xml(abs(p.url))}</link><guid isPermaLink="true">${xml(abs(p.url))}</guid><description>${xml(p.audio?.length && p.recordingClassification === 'excerpt' ? 'Original sermon excerpt. ' + p.summary : p.audio?.length && p.recordingClassification !== 'complete_sermon' ? 'Original sermon recording. ' + p.summary : p.summary)}</description>${p.publishedAtInstant ? `<pubDate>${new Date(p.publishedAtInstant).toUTCString()}</pubDate>` : ''}${p.audio?.[0] ? `<enclosure url="${xml(abs(p.audio[0]))}" length="${statSync(resolve(root, p.audio[0])).size}" type="${mime(p.audio[0])}"/>` : ''}</item>`).join('')}</channel></rss>\n`;
    writeFileSync(resolve(dir, `${key}.rss.xml`), rss);
    // Atom entry updated is mandatory. Undated records are deliberately omitted.
    const dated = items.filter(p => p.publishedAtInstant);
    const atom = `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${xml(abs(`feeds/${key}.atom.xml`))}</id><title>NEWS: ${xml(label)}</title><author><name>${xml(author)}</name></author><subtitle>${xml(description)}</subtitle><link href="${xml(abs(`feeds/${key}.atom.xml`))}" rel="self"/><link href="${xml(base)}"/><updated>${new Date(updated).toISOString()}</updated>${dated.map(p => `<entry><id>${xml(abs(p.url))}</id><title>${xml(p.title)}</title><link href="${xml(abs(p.url))}"/><summary>${xml(p.summary)}</summary><updated>${p.publishedAtInstant}</updated><published>${p.publishedAtInstant}</published></entry>`).join('')}</feed>\n`;
    writeFileSync(resolve(dir, `${key}.atom.xml`), atom);
  }
  return Object.keys(feedGroups).length * 2;
}
export function podcastIssues(records) {
  const episodes = records.filter(p => p.audio?.length && p.podcastEpisode === true);
  const issues = [];
  const configPath = resolve(root, 'content/podcast.json');
  if (!existsSync(configPath)) issues.push('Approved content/podcast.json identity and square artwork are required.');
  else {
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    for (const key of ['title', 'description', 'language', 'category', 'artwork']) if (!config[key]) issues.push(`Podcast ${key} is required.`);
    if (config.approved !== true) issues.push('Podcast identity requires explicit approval.');
    if (typeof config.explicit !== 'boolean') issues.push('Podcast explicit content classification is required.');
    if (config.artwork?.approved !== true) issues.push('Podcast artwork requires explicit approval.');
    let artworkPath;
    if (config.artwork?.path) {
      try { artworkPath = resourcePath(config.artwork.path, 'artwork', 'podcast', { publicBuild: true }); }
      catch { issues.push('Podcast artwork must be an authorized public asset.'); }
    }
    if (config.artwork && (!/^assets\/[a-zA-Z0-9_.-]+\.(?:png|jpg|jpeg)$/.test(config.artwork.path || '') || !artworkPath || config.artwork.width < 1400 || config.artwork.height < 1400 || config.artwork.width > 3000 || config.artwork.width !== config.artwork.height)) issues.push('Podcast artwork must be approved, square, and 1400 to 3000 px.');
    else if (config.artwork) {
      try {
        const actual = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', artworkPath], { encoding:'utf8' }).trim();
        if (actual !== `${config.artwork.width}x${config.artwork.height}`) issues.push('Podcast artwork dimensions do not match the file.');
      } catch (error) { issues.push(`ffprobe is required to verify podcast artwork dimensions: ${error.message}`); }
    }
  }
  if (!episodes.length) issues.push('No approved complete sermon episodes are marked podcastEpisode. Existing recordings lack confirmed complete sermon classification.');
  const enclosureUrls = episodes.map(p => p.audio?.[0]).filter(Boolean);
  if (new Set(enclosureUrls).size !== enclosureUrls.length) issues.push('Podcast episodes require unique enclosure URLs.');
  for (const p of episodes) {
    if (p.recordingClassification !== 'complete_sermon') issues.push(`${p.id}: confirm the recording is a complete sermon.`);
    if (!p.publishedAt || !p.publishedAtInstant) issues.push(`${p.id}: actual publication date and UTC timestamp are required.`);
    if (!p.episodeDescription) issues.push(`${p.id}: approved episode description is required.`);
    if (p.explicit === undefined) issues.push(`${p.id}: explicit content classification is required.`);
    if (!p.audio?.[0]) issues.push(`${p.id}: original audio enclosure is required.`);
    if (p.audio?.[0] && !/\.(?:mp3|m4a)$/.test(p.audio[0])) issues.push(`${p.id}: directory podcast audio must be MP3 or AAC in M4A.`);
    if (p.audio?.[0] && !statSync(resolve(root, p.audio[0])).size) issues.push(`${p.id}: audio enclosure is empty.`);
    if (!p.audioDuration) issues.push(`${p.id}: verified duration is required.`);
    else if (p.audio?.[0]) {
      try {
        const measured = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', resolve(root, p.audio[0])], { encoding: 'utf8' }).trim());
        const [h, m, s] = p.audioDuration.split(':').map(Number);
        if (!Number.isFinite(measured) || Math.abs(measured - (h * 3600 + m * 60 + s)) > 2) issues.push(`${p.id}: audio duration does not match ffprobe.`);
      } catch (error) { issues.push(`${p.id}: ffprobe is required to verify audio duration: ${error.message}`); }
    }
  }
  return { issues, episodes };
}
export function generatePodcast(records) {
  const { issues, episodes } = podcastIssues(records);
  if (issues.length) {
    const stale = resolve(root, 'feeds/podcast.xml');
    if (existsSync(stale)) unlinkSync(stale);
    return false;
  }
  const config = JSON.parse(readFileSync(resolve(root, 'content/podcast.json'), 'utf8'));
  const items = episodes.map(p => `<item><title>${xml(p.title)}</title><link>${xml(abs(p.url))}</link><guid isPermaLink="true">${xml(abs(p.url))}</guid><description>${xml(p.episodeDescription)}</description><pubDate>${new Date(p.publishedAtInstant).toUTCString()}</pubDate><enclosure url="${xml(abs(p.audio[0]))}" length="${statSync(resolve(root, p.audio[0])).size}" type="${mime(p.audio[0])}"/><itunes:duration>${xml(p.audioDuration)}</itunes:duration><itunes:explicit>${p.explicit ? 'true' : 'false'}</itunes:explicit></item>`).join('');
  writeFileSync(resolve(root, 'feeds/podcast.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>${xml(config.title)}</title><link>${xml(base)}</link><description>${xml(config.description)}</description><language>${xml(config.language)}</language><itunes:author>Nazarite Early World Synagogue (NEWS)</itunes:author><itunes:category text="${xml(config.category)}"/><itunes:image href="${xml(abs(config.artwork.path))}"/><itunes:explicit>${config.explicit ? 'true' : 'false'}</itunes:explicit>${items}</channel></rss>\n`);
  return true;
}
