import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { root, base, escape as e, loadPublications, validate } from './publications.mjs';
import { feedLinks, jsonLd, org, publicationSchema, collectionSchema, generateFeeds, generatePodcast, podcastIssues } from './distribution.mjs';
import { buildResearch } from './research.mjs';

const previewId = process.argv[2];
const all = validate(loadPublications({ includePrivate: Boolean(previewId) }), { publicBuild: !previewId });
const publications = all.filter(p => p.status === 'published' && p.approved === true);
const podcastReady = podcastIssues(publications).issues.length === 0;
const byId = new Map(publications.map(p => [p.id, p]));
const absolute = path => new URL(path, base).href;
const verificationPath = resolve(root, 'content/search-verification.json');
const verification = existsSync(verificationPath) ? JSON.parse(readFileSync(verificationPath, 'utf8')) : {};
for (const key of Object.keys(verification)) if (!['google', 'bing'].includes(key) || typeof verification[key] !== 'string' || (verification[key] && !/^[A-Za-z0-9_=-]{8,256}$/.test(verification[key]))) throw new Error(`Invalid search verification configuration: ${key}`);
const verificationMeta = `${verification.google ? `<meta name="google-site-verification" content="${e(verification.google)}">` : ''}${verification.bing ? `<meta name="msvalidate.01" content="${e(verification.bing)}">` : ''}`;
const analytics = JSON.parse(readFileSync(resolve(root, 'content/analytics.json'), 'utf8'));
if (typeof analytics.enabled !== 'boolean' || typeof analytics.endpoint !== 'string' || (analytics.enabled && (!/^https:\/\/[a-z0-9.-]+(?::443)?\/[a-zA-Z0-9/_-]+$/.test(analytics.endpoint) || analytics.endpoint.includes('github.io')))) throw new Error('Analytics requires a verified HTTPS aggregate endpoint without query parameters.');
const analyticsTag = analytics.enabled ? `<script src="analytics.js" data-endpoint="${e(analytics.endpoint)}" defer></script>` : '';
const local = path => '../../' + path;
const audioType = path => path.endsWith('.ogg') ? 'audio/ogg' : path.endsWith('.m4a') ? 'audio/mp4' : path.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
const fragment = path => readFileSync(resolve(root, path), 'utf8');
const collectionNames = { teachings: 'Teachings', 'bible-studies': 'Bible Studies', 'audio-sermons': 'Audio Sermons', worship: 'Worship', resources: 'Resources', videos: 'Videos', subscribe: 'Follow NEWS', about: 'About NEWS' };
const collectionSummaries = { teachings:'Read approved NEWS messages rooted in Scripture.', 'bible-studies':'Explore expanded Bible study editions and Scripture references.', 'audio-sermons':'Listen to original sermon recordings from published messages.', worship:'Read approved original worship lyrics and explore any published recordings.', resources:'Search approved teachings, Bible studies, original recordings, and worship resources.', videos:'Watch approved NEWS videos when available.', subscribe:'Follow approved NEWS teachings, Bible studies, sermon recordings and worship resources with RSS or Atom.', about:'The vision and published work of Nazarite Early World Synagogue.' };
const collectionPaths = Object.keys(collectionNames).map(name => `${name}/`);
const collectionOf = {
  teachings: p => p.kind === 'sermon' || p.categories?.includes('Christian message'),
  'bible-studies': p => p.categories?.includes('Bible study') || p.kind === 'publication',
  'audio-sermons': p => Boolean(p.audio?.length),
  worship: p => p.kind === 'song' || p.categories?.includes('Worship'),
  resources: () => true,
  videos: p => Boolean(p.youtube),
  subscribe: () => false,
  about: () => false
};
const navItems = [['', 'Home'], ['teachings/', 'Teachings'], ['bible-studies/', 'Bible Studies'], ['audio-sermons/', 'Audio Sermons'], ['worship/', 'Worship'], ['scripture/', 'Scripture'], ['resources/', 'Resources'], ['subscribe/', 'Follow NEWS'], ['about/', 'About NEWS']];
function navigation(prefix, active) {
  const links = navItems.map(([path, label]) => `<a href="${prefix}${path || 'index.html'}"${path === active ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="news-header" id="home"><div class="shell news-header-inner"><a class="news-brand" href="${prefix}index.html"><img src="${prefix}assets/ministry-logo.webp" alt="NEWS ministry crest" width="54" height="54"><span><strong>NEWS</strong><small>Nazarite Early World Synagogue</small></span></a><nav class="news-desktop-nav" aria-label="Primary navigation">${links}</nav><button class="news-menu-button" type="button" aria-label="Open navigation" aria-controls="news-mobile-menu" aria-expanded="false" data-menu-button>Menu <span aria-hidden="true">☰</span></button></div><nav id="news-mobile-menu" class="news-mobile-menu" aria-label="Mobile navigation" hidden>${links}</nav></header>`;
}
function footer(prefix) {
  return `<footer class="news-footer"><div class="shell news-footer-main"><div><img src="${prefix}assets/ministry-logo.webp" alt="NEWS ministry crest" width="64" height="64"><p>Nazarite Early World Synagogue</p><small>Scripture. Revelation. Transformation.</small></div><nav aria-label="Footer navigation">${navItems.map(([path,label]) => `<a href="${prefix}${path || 'index.html'}">${label}</a>`).join('')}</nav></div><div class="shell news-footer-bottom">© Nazarite Early World Synagogue (NEWS)</div></footer>`;
}
function card(p, prefix = '') {
  const art = p.artwork || p.thumbnail;
  const formats = [p.audio?.length && 'Audio', p.essay && 'Bible study', p.studyGuide && 'Study guide', p.writtenMessage && 'Written message', p.lyrics && 'Lyrics', p.pdf && 'PDF', p.youtube && 'Video'].filter(Boolean);
  return `<a class="news-resource-card" data-id="${e(p.id)}" href="${prefix}${e(p.url)}">${art ? `<span class="news-card-art"><img src="${prefix}${e(art.path)}" alt="${e(art.alt)}" width="${art.width}" height="${art.height}" loading="lazy" decoding="async"></span>` : `<span class="news-card-art news-card-type" aria-hidden="true">${p.kind === 'song' ? 'Worship' : 'NEWS'}</span>`}<span class="news-card-content"><span class="news-card-kicker">${e(p.number)} · ${e(p.kind === 'song' ? 'Worship' : p.categories?.[0] || p.kind)}</span><strong>${e(p.title)}</strong>${p.primaryScripture ? `<span class="news-card-scripture">${e(p.primaryScripture)}</span>` : ''}<span class="news-card-summary">${e(p.summary)}</span><span class="news-card-formats">${formats.map(e).join(' · ')}</span>${p.publishedAt ? `<time datetime="${e(p.publishedAt)}">${e(p.publishedAt)}</time>` : ''}<span class="news-card-action">Explore resource <span aria-hidden="true">↗</span></span></span></a>`;
}
function shellPage(title, summary, path, body, prefix = '../', items = []) {
  const canonical = absolute(path);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#341c2b"><title>${e(title)} | NEWS</title><meta name="description" content="${e(summary)}"><link rel="canonical" href="${e(canonical)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Nazarite Early World Synagogue (NEWS)"><meta property="og:title" content="${e(title)} | NEWS"><meta property="og:description" content="${e(summary)}"><meta property="og:url" content="${e(canonical)}"><meta property="og:image" content="${e(absolute('assets/ministry-logo.webp'))}"><meta property="og:image:alt" content="NEWS ministry crest"><meta name="twitter:card" content="summary_large_image">${verificationMeta}${feedLinks(prefix, podcastReady)}<link rel="icon" href="${prefix}assets/ministry-logo.webp"><link rel="stylesheet" href="${prefix}styles.css"><script type="application/ld+json">${jsonLd(collectionSchema(path.slice(0,-1),title,summary,items))}</script></head><body><a class="skip-link" href="#main">Skip to main content</a>${navigation(prefix,path === 'videos/' ? 'resources/' : path)}<main id="main">${body}</main>${footer(prefix)}<script src="${prefix}script.js" defer></script><script src="${prefix}research-browser.mjs" type="module"></script>${analytics.enabled ? analyticsTag.replace('src="analytics.js"', `src="${prefix}analytics.js"`) : ''}</body></html>\n`;
}
function plainText(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|#160);/g, ' ').replace(/&(?:amp|#38);/g, '&').replace(/&(?:quot|#34);/g, '"').replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (_, hex, dec) => String.fromCodePoint(parseInt(hex || dec, hex ? 16 : 10))).replace(/\s+/g, ' ').trim();
}
function indexRecord(p) {
  const text = ['transcription', 'writtenMessage', 'essay', 'lyrics'].filter(key => p[key]).map(key => plainText(fragment(p[key]))).join(' ');
  const refs = [p.primaryScripture, ...(p.additionalScriptures || [])].filter(Boolean);
  const indexed = research.index.publications.find(x => x.id === p.id) || {references:[]};
  return { id:p.id, number:p.number, title:p.title, summary:p.summary, url:p.url, kind:p.kind, categories:p.categories || [], topics:p.topics || [], scriptures:refs, books:[...new Set(refs.map(x => x.replace(/^([1-3] )?([A-Za-z]+).*/, (_, n, book) => (n || '') + book)))], references:indexed.references, studyGuide:Boolean(p.studyGuide), researchReferences:p.researchReferences || [], audio:Boolean(p.audio?.length || p.worshipAudio?.length), pdf:Boolean(p.pdf), video:Boolean(p.youtube), text };
}
const research = buildResearch(publications,{shellPage,card});
const section = (id, label, body) => `<section class="publication-section" id="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${label}</h2>${body}</section>`;
const link = (url, label, download = false) => `<a class="publication-link" href="${e(url)}"${download ? ' download' : ''}>${e(label)} <span aria-hidden="true">↗</span></a>`;
function page(p, preview = false) {
  const canonical = absolute(p.url);
  const art = p.artwork || p.thumbnail || { path: 'assets/ministry-logo.webp', alt: 'NEWS ministry crest', width: 900, height: 900 };
  const socialArt = `social-art/${p.id}/landscape.png`;
  const shareArt = existsSync(resolve(root, socialArt)) ? socialArt : art.path;
  const audio = p.audio?.length ? section('original-audio', 'Original spoken recording', `<p>${e(p.sourceNote || 'Original recording associated with this publication.')}</p><div class="news-audio"><audio controls preload="none" aria-label="Original recording for ${e(p.title)}">${p.audio.map(path => `<source src="${e(local(path))}" type="${audioType(path)}">`).join('')}Your browser does not support audio playback.</audio><div class="news-audio-tools"><label>Playback speed <select data-audio-speed><option value="1">Normal</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>${link(local(p.audio[0]), 'Download original recording', true)}</div><p class="news-audio-status" role="status" aria-live="polite"></p></div>`) : '';
  const content = [
    p.transcription && section('transcription', 'Verbatim transcription', `<p class="publication-source">Original spoken words, transcribed without theological rewriting.</p><div class="study-article">${fragment(p.transcription)}</div>`),
    p.writtenMessage && section('written-message', 'Approved written message', `<p class="publication-source">Edited written material. ${e(p.sourceNote || '')}</p><article class="sermon">${fragment(p.writtenMessage).replace('<span>2 MIN READ</span>', '')}</article>`),
    p.essay && section('bible-study', 'Extended Bible study', `<p class="publication-source">Approved expanded study. ${e(p.sourceNote || '')}</p><div class="study-article">${fragment(p.essay)}</div>`),
    p.lyrics && section('worship-lyrics', 'Worship lyrics', `<div class="publication-lyrics">${fragment(p.lyrics)}</div>`)
  ].filter(Boolean).join('');
  const indexed = research.index.publications.find(x => x.id === p.id) || {references:[]};
  const declared = indexed.references.filter(x => x.approval === 'editorially-declared');
  const detected = indexed.references.filter(x => x.approval !== 'editorially-declared');
  const refs = declared.length || detected.length ? section('scripture-references', 'Scripture references', `<p>Declared references are supplied in approved publication metadata. References detected in approved writing need editorial review.</p>${declared.length ? `<h3>Declared references</h3><ul class="publication-references">${declared.map(x => `<li><a href="../../scripture/books/${e(x.bookId)}/">${e(x.original)}</a> <small>${e(x.relationship)}</small></li>`).join('')}</ul>` : ''}${detected.length ? `<h3>Detected in approved writing</h3><ul class="publication-references">${detected.map(x => `<li>${e(x.original)} <small>Detected in ${e(x.source)} at line ${x.line}; editorial verification pending</small></li>`).join('')}</ul>` : ''}<a href="../../scripture/">Browse Scripture Explorer</a>`) : '';
  const questions = p.reflectionQuestions?.length ? section('reflection-questions', 'Personal reflection', `<ol>${p.reflectionQuestions.map(x => `<li>${e(x)}</li>`).join('')}</ol>`) : '';
  const guide = p.studyGuide ? section('study-guide', e(p.studyGuide.title), Object.entries({objectives:'Study objectives',openingQuestions:'Opening questions',biblicalContext:'Biblical context',observations:'Passage observations',interpretiveDiscussion:'Interpretive discussion',supportingScripture:'Supporting Scripture',reflectionQuestions:'Reflection questions',practicalApplication:'Practical application',prayerPoints:'Prayer points',additionalReading:'Additional reading'}).filter(([key]) => p.studyGuide[key]?.length).map(([key,label]) => `<h3>${label}</h3><ul>${p.studyGuide[key].map(value => `<li>${e(value)}</li>`).join('')}</ul>`).join('')) : '';
  const citations = p.researchReferences?.length ? section('research-references','Research references',`<ul>${p.researchReferences.map(citation => `<li>${e(citation.title)}${citation.author ? ` · ${e(citation.author)}` : ''}${citation.publisher ? ` · ${e(citation.publisher)}` : ''}${citation.date ? ` · ${e(citation.date)}` : ''}${citation.reference ? ` · ${e(citation.reference)}` : ''}${citation.url ? ` · <a href="${e(citation.url)}" rel="noopener noreferrer">Source</a>` : ''}</li>`).join('')}</ul>${p.sourceCitations?.length ? `<h3>Citations within this edition</h3><ul>${p.sourceCitations.map(c => `<li>${e(c.sourceField)} · ${e(c.locator)} · ${e(p.researchReferences[c.referenceIndex].title)}</li>`).join('')}</ul>` : ''}`) : '';
  const downloads = [p.pdf && link(local(p.pdf), 'Download PDF publication', true), p.infographic && link(local(p.infographic), 'Download infographic', true)].filter(Boolean);
  const resources = downloads.length ? section('downloads', 'Publication downloads', `<div class="publication-links">${downloads.join('')}</div>`) : '';
  const video = p.youtube ? section('video', 'Video', `${p.thumbnail ? `<img class="publication-video-art" src="${e(local(p.thumbnail.path))}" alt="${e(p.thumbnail.alt)}" width="${p.thumbnail.width}" height="${p.thumbnail.height}" loading="lazy">` : ''}${link(p.youtube, 'Watch on YouTube')}`) : '';
  const worship = p.worshipAudio?.length ? section('worship-audio', 'Worship audio', `<audio controls preload="none" aria-label="Worship audio">${p.worshipAudio.map(path => `<source src="${e(local(path))}" type="${audioType(path)}">`).join('')}</audio>`) : '';
  const relatedItems = research.related[p.id] || [];
  const related = relatedItems.length ? section('related-publications', 'Related teachings', `<ul class="publication-references">${relatedItems.map(item => `<li>${link(local(byId.get(item.id).url),byId.get(item.id).title)} <small>${e(item.reason)}</small></li>`).join('')}</ul>`) : '';
  const dates = [p.recordedAt && 'Recorded ' + e(p.recordedAt), p.publishedAt && 'Published ' + e(p.publishedAt)].filter(Boolean).join(' · ');
  const activeCollection = p.kind === 'song' ? 'worship/' : p.categories?.includes('Bible study') ? 'bible-studies/' : p.kind === 'video' ? 'resources/' : 'teachings/';
  const tocItems = [['original-audio','Original recording'],['transcription','Verbatim transcription'],['written-message','Approved written message'],['bible-study','Extended Bible study'],['worship-lyrics','Worship lyrics'],['scripture-references','Scripture references'],['study-guide','Study guide'],['research-references','Research references'],['reflection-questions','Reflection questions'],['downloads','Downloads'],['related-publications','Related teachings']].filter(([id]) => Boolean(({ 'original-audio':audio, transcription:p.transcription, 'written-message':p.writtenMessage, 'bible-study':p.essay, 'worship-lyrics':p.lyrics, 'scripture-references':refs, 'study-guide':guide, 'research-references':citations, 'reflection-questions':questions, downloads:resources, 'related-publications':related })[id]));
  const toc = tocItems.length > 2 ? `<nav class="news-publication-toc" aria-label="On this page"><strong>On this page</strong>${tocItems.map(([id,label]) => `<a href="#${id}">${label}</a>`).join('')}</nav>` : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#faf8f3"><title>${e(p.title)} | NEWS</title><meta name="description" content="${e(p.summary)}">${preview ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${e(canonical)}">`}<meta property="og:type" content="article"><meta property="og:site_name" content="Nazarite Early World Synagogue (NEWS)"><meta property="og:title" content="${e(p.title)}"><meta property="og:description" content="${e(p.summary)}"><meta property="og:url" content="${e(canonical)}"><meta property="og:image" content="${e(absolute(shareArt))}"><meta property="og:image:alt" content="${e(shareArt === socialArt ? `${p.title} NEWS publication sharing graphic with ${art.alt}` : art.alt)}"><meta property="og:image:width" content="${shareArt === socialArt ? 1200 : art.width}"><meta property="og:image:height" content="${shareArt === socialArt ? 630 : art.height}"><meta name="twitter:card" content="summary_large_image">${verificationMeta}${feedLinks('../../', podcastReady)}<link rel="icon" href="../../assets/ministry-logo.webp"><link rel="stylesheet" href="../../styles.css"><script type="application/ld+json">${jsonLd(publicationSchema(p))}</script></head>
<body><a class="skip-link" href="#main">Skip to main content</a>${navigation('../../', activeCollection)}<main id="main"><div class="publication-hero"><div class="shell publication-hero-grid"><div><a class="back-link" href="../../resources/">← Resource library</a><p class="card-eyebrow">${e(p.number)} · ${e(p.categories?.join(' · ') || p.kind)}</p><h1>${e(p.title)}</h1>${p.subtitle ? `<p class="publication-subtitle">${e(p.subtitle)}</p>` : ''}<p class="publication-summary">${e(p.summary)}</p>${p.primaryScripture ? `<p class="publication-primary"><strong>Primary Scripture</strong> ${e(p.primaryScripture)}</p>` : ''}${p.speaker ? `<p>Speaker: ${e(p.speaker)}</p>` : ''}${dates ? `<p class="publication-dates">${dates}</p>` : ''}${preview ? '' : `<div class="publication-links"><button type="button" data-study-save="${e(p.id)}">Bookmark this publication</button><button type="button" data-study-read="${e(p.id)}">Mark as read</button><a href="../../study-tools/">Personal study tools</a></div>`}</div><div class="publication-art"><img src="${e(local(art.path))}" alt="${e(art.alt)}" width="${art.width}" height="${art.height}" decoding="async"></div></div></div><div class="shell publication-content">${toc}${audio}${content}${refs}${guide}${citations}${questions}${resources}${video}${worship}${related}<div class="publication-share" aria-label="Share this publication"><h2>Share this publication</h2><button type="button" class="share-button" data-share="native">Share on this device</button><button type="button" class="share-button" data-share="copy">Copy link</button><div class="share-links">${[['WhatsApp',`https://api.whatsapp.com/send?text=${encodeURIComponent(p.title+' '+canonical)}`],['Facebook',`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonical)}&text=${encodeURIComponent(p.title)}`],['Telegram',`https://t.me/share/url?url=${encodeURIComponent(canonical)}&text=${encodeURIComponent(p.title)}`],['X',`https://twitter.com/intent/tweet?url=${encodeURIComponent(canonical)}&text=${encodeURIComponent(p.title)}`],['LinkedIn',`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`],['Email',`mailto:?subject=${encodeURIComponent(p.title)}&body=${encodeURIComponent(p.summary+'\n'+canonical)}`]].map(([label,url])=>`<a href="${e(url)}" ${label==='Email'?'':`target="_blank" rel="noopener noreferrer"`}>${label}</a>`).join('')}</div></div></div></main>${footer('../../')}<div class="toast" id="toast" role="status" aria-live="polite"></div><script src="../../script.js" defer></script>${preview ? '' : '<script src="../../research-browser.mjs" type="module"></script>'}${preview ? '' : analyticsTag.replace('src="analytics.js"', 'src="../../analytics.js"')}</body></html>
`;
  return html;
}
if (previewId) {
  const draft = all.find(p => p.id === previewId);
  if (!draft) throw new Error(`Publication not found: ${previewId}`);
  const dir = resolve(root, 'preview', previewId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), page(draft, true));
  console.log(`Prepared local-only preview: preview/${previewId}/`);
  process.exit(0);
}
const manifestPath = resolve(root, 'publications/.generated.json');
const prior = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
for (const id of prior) {
  if (!/^(?:message|song|study|video)-\d{3}$/.test(id)) throw new Error('Invalid generated page manifest');
  if (!publications.some(p => p.id === id)) {
    const stale = resolve(root, 'publications', id, 'index.html');
    if (existsSync(stale)) unlinkSync(stale);
  }
}
for (const p of publications) {
  const dir = resolve(root, p.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), page(p));
}
writeFileSync(manifestPath, JSON.stringify(publications.map(p => p.id), null, 2) + '\n');
const catalog = publications.map(p => ({ id: p.id, kind: p.kind, label: p.label || [p.number, p.primaryScripture].filter(Boolean).join(' · '), title: p.title, summary: p.summary, url: p.url, ...(p.artwork ? { image: p.artwork.path, imageAlt: p.artwork.alt, imageWidth: p.artwork.width, imageHeight: p.artwork.height } : {}), action: p.action || (p.kind === 'song' ? 'Read the lyrics' : 'Explore publication') }));
writeFileSync(resolve(root, 'content/catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
const cards = catalog.map(p => `<a class="library-card" href="${e(p.url)}" data-kind="${e(p.kind)}">${p.image ? `<div class="library-art"><img src="${e(p.image)}" alt="${e(p.imageAlt)}" width="${p.imageWidth}" height="${p.imageHeight}" loading="lazy" decoding="async"></div>` : `<div class="library-art library-art-lyrics" aria-hidden="true"><span>♪</span><strong>${e(p.title)}</strong><small>ORIGINAL WORSHIP LYRICS</small></div>`}<div class="library-body"><span class="card-eyebrow">${e(p.label)}</span><h3>${e(p.title)}</h3><p>${e(p.summary)}</p><span class="card-read">${e(p.action)} <span aria-hidden="true">↗</span></span></div></a>`).join('\n      ');
const indexPath = resolve(root, 'index.html');
let index = readFileSync(indexPath, 'utf8');
if (!index.includes('<!-- catalog:start -->') || !index.includes('<!-- catalog:end -->')) throw new Error('Catalog markers missing from index.html');
index = index.replace(/<!-- catalog:start -->[\s\S]*?<!-- catalog:end -->/, `<!-- catalog:start -->\n      ${cards}\n      <!-- catalog:end -->`);
index = index.replace(/<span class="discover-note">\d+ PUBLISHED RESOURCES<\/span>/, `<span class="discover-note">${publications.length} PUBLISHED RESOURCES</span>`);
const announcement = JSON.parse(readFileSync(resolve(root, 'content/announcements/upcoming-teaching.json'), 'utf8'));
if (announcement.type !== 'upcoming-teaching-announcement' || announcement.status !== 'published' || announcement.approved !== true || !announcement.title || !/^Romans 8:2$/.test(announcement.primaryScripture) || !announcement.summary || /—|&mdash;/.test(JSON.stringify(announcement))) throw new Error('Invalid approved upcoming teaching announcement');
if (!index.includes('<!-- announcement:start -->') || !index.includes('<!-- announcement:end -->')) throw new Error('Announcement markers missing from index.html');
index = index.replace(/<!-- announcement:start -->[\s\S]*?<!-- announcement:end -->/, `<!-- announcement:start --><section class="coming-section" id="upcoming"><div class="shell coming-content"><span class="coming-icon" aria-hidden="true">✦</span><div><div class="small-overline">UPCOMING MESSAGE</div><h2>${e(announcement.title)}</h2><p>${e(announcement.summary)}</p></div><span class="coming-pill">COMING SOON</span></div></section><!-- announcement:end -->`);
const featured = publications.filter(p => p.featured === true);
if (featured.length > 1) throw new Error('Only one approved publication may be featured on the home page.');
const firstMessage = featured[0];
if (firstMessage?.writtenMessage && /<article class="sermon(?: [^"]*)?"/.test(index)) {
  const excerpt = [...fragment(firstMessage.writtenMessage).matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g)].slice(0, 3).map(match => match[0]).join('');
  const teaser = `<article class="sermon news-feature-excerpt" aria-label="Featured teaching: ${e(firstMessage.title)}"><div class="sermon-meta">${e(firstMessage.number)} · APPROVED WRITTEN MESSAGE</div>${excerpt}<a class="news-button" href="${e(firstMessage.url)}">Read the complete message <span aria-hidden="true">↗</span></a></article>`;
  index = index.replace(/<article class="sermon(?: [^"]*)?"[\s\S]*?<\/article>/, teaser);
}
const replaceChrome = (html, prefix, active) => html.replace(/<header class="(?:site-header|news-header)"[\s\S]*?<\/header>/, navigation(prefix, active)).replace(/<footer class="(?:site-footer|news-footer)">[\s\S]*?<\/footer>/, footer(prefix));
if (index.includes('<header class="')) index = replaceChrome(index, '', '');
if (index.includes('<!-- collections:start -->') && index.includes('<!-- collections:end -->')) {
  const topics = [...new Set(publications.flatMap(p => p.topics || []))].sort((a,b) => a.localeCompare(b));
  const browse = `<section class="news-browse" aria-labelledby="browse-title"><div class="shell"><p class="news-kicker">EXPLORE THE LIBRARY</p><h2 id="browse-title">Follow a thread through Scripture.</h2><p>Search approved teachings, study editions, original recordings, and worship resources.</p><div class="news-topic-list">${topics.map(topic => `<a href="resources/?topic=${encodeURIComponent(topic)}">${e(topic)}</a>`).join('')}</div><a class="news-button" href="resources/">Open the searchable library <span aria-hidden="true">↗</span></a></div></section><section class="news-collections"><div class="shell"><p class="news-kicker">PUBLISHED COLLECTIONS</p><h2>Read, study, and listen.</h2><div class="news-collection-grid">${['teachings','bible-studies','audio-sermons','worship'].map(name => `<a href="${name}/"><strong>${e(collectionNames[name])}</strong><span>${publications.filter(collectionOf[name]).length} ${publications.filter(collectionOf[name]).length === 1 ? 'resource' : 'resources'} <span aria-hidden="true">↗</span></span></a>`).join('')}</div></div></section>`;
  index = index.replace(/<!-- collections:start -->[\s\S]*?<!-- collections:end -->/, `<!-- collections:start -->${browse}<!-- collections:end -->`);
}
index = index.replace(/<!-- distribution-head:start -->[\s\S]*?<!-- distribution-head:end -->/g, '');
index = index.replace(/<script type="application\/ld\+json">\{"@context":"https:\/\/schema.org","@type":"WebSite"[\s\S]*?<\/script>/, '');
index = index.replace(/\n[ \t]+\n/g, '\n\n');
index = index.replace('</head>', `<!-- distribution-head:start -->${verificationMeta}${feedLinks('', podcastReady)}<script type="application/ld+json">${jsonLd({ '@context':'https://schema.org', '@graph':[org,{ '@type':'WebSite', '@id':base+'#website', name:'Nazarite Early World Synagogue (NEWS)', url:base, publisher:{'@id':org['@id']} }] })}</script><!-- distribution-head:end --></head>`);
index = index.replace(/<!-- analytics:start -->[\s\S]*?<!-- analytics:end -->/g, '');
index = index.replace('</body>', `<!-- analytics:start -->${analyticsTag}<!-- analytics:end --></body>`);
writeFileSync(indexPath, index);
const gospelPath = resolve(root, 'gospel.html');
if (existsSync(gospelPath)) {
  let gospel = readFileSync(gospelPath, 'utf8');
  if (gospel.includes('<header class="')) gospel = replaceChrome(gospel, '', 'bible-studies/');
  const legacyStudy = publications.find(p => p.legacyUrl === 'gospel.html');
  if (!legacyStudy) throw new Error('Approved permanent edition missing for gospel.html');
  gospel = gospel.replaceAll('https://nisongmonyimba.github.io/news-ministry/gospel.html', absolute(legacyStudy.url));
  gospel = gospel.replace('<title>Is the Gospel You Hear From Man or From Christ? | NEWS</title>', '<title>Expanded Bible Study: Is the Gospel You Hear From Man or From Christ? | NEWS</title>');
  gospel = gospel.replace(/<!-- distribution-head:start -->[\s\S]*?<!-- distribution-head:end -->/g, '');
  gospel = gospel.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  gospel = gospel.replace('</head>', `<!-- distribution-head:start -->${verificationMeta}${feedLinks('', podcastReady)}<script type="application/ld+json">${jsonLd({ '@context':'https://schema.org', '@graph':[org,{ '@type':'WebPage', url:absolute('gospel.html'), name:'Expanded Bible Study: '+legacyStudy.title, isBasedOn:absolute(legacyStudy.url) }] })}</script><!-- distribution-head:end --></head>`);
  gospel = gospel.replace(/<!-- analytics:start -->[\s\S]*?<!-- analytics:end -->/g, '');
  gospel = gospel.replace('</body>', `<!-- analytics:start -->${analyticsTag}<!-- analytics:end --></body>`);
  writeFileSync(gospelPath, gospel);
}
const records = publications.map(indexRecord);
writeFileSync(resolve(root, 'content/search-index.json'), JSON.stringify(records) + '\n');
for (const name of Object.keys(collectionNames)) {
  const items = publications.filter(collectionOf[name]);
  const summary = collectionSummaries[name];
  const intro = name === 'about' ? `<div class="news-about-copy"><p>NEWS is Nazarite Early World Synagogue. Our vision is to make Christian teaching and worship accessible in a form that draws people beyond surface-level reading toward prayerful, Scripture-rooted understanding.</p><p>We believe the goal of biblical learning is a deeper knowledge of Jesus Christ and a life increasingly shaped by His truth.</p><a class="news-button" href="../teachings/">Begin with the teachings <span aria-hidden="true">↗</span></a></div>` : `<p>${e(summary)}</p>${name === 'resources' ? '<p><a href="../videos/">Browse the video collection</a></p>' : ''}`;
  const search = name === 'resources' ? `<form class="news-search" id="resource-search" role="search"><label for="search-query">Search publications and approved text</label><div class="news-search-row"><input id="search-query" name="q" type="search" autocomplete="off" placeholder="Search title, Scripture, topic, or text"><button type="submit">Search</button></div><div class="news-filter-grid"><label>Resource type<select name="type" id="filter-type"><option value="">All types</option></select></label><label>Scripture book<select name="book" id="filter-book"><option value="">All books</option></select></label><label>Topic<select name="topic" id="filter-topic"><option value="">All topics</option></select></label><label>Category<select name="category" id="filter-category"><option value="">All categories</option></select></label><fieldset class="news-media-filter"><legend>Available media</legend><label><input type="checkbox" name="media" value="Audio"> Audio</label><label><input type="checkbox" name="media" value="PDF"> PDF</label><label><input type="checkbox" name="media" value="Video"> Video</label></fieldset></div><label><input type="checkbox" name="study" value="1"> Approved study guide available</label><p>Selected media formats use any-match semantics. Other filters use all-match semantics.</p><button type="button" class="news-clear" id="clear-filters">Clear filters</button></form><p id="result-count" class="news-result-count" role="status" aria-live="polite"></p>` : '';
  const feeds = name === 'subscribe' ? `<div class="news-subscribe"><h2>Follow with a feed reader</h2><p>Copy an RSS or Atom link into a compatible feed reader. RSS includes undated approved resources. Atom lists only resources with a verified publication timestamp.</p>${Object.entries({all:'All resources',teachings:'Christian teachings',studies:'Bible studies',sermons:'Original sermon recordings',worship:'Worship resources'}).map(([key,label])=>`<div><h3>${label}</h3><a href="../feeds/${key}.rss.xml" type="application/rss+xml">RSS feed</a> · <a href="../feeds/${key}.atom.xml" type="application/atom+xml">Atom feed</a></div>`).join('')}<h2>Sermon audio and publications</h2><p><a href="../audio-sermons/">Listen to available sermon recordings</a>, <a href="../videos/">check for approved videos</a>, or <a href="../resources/">browse all publications</a>. ${podcastReady ? '<a href="../feeds/podcast.xml">Follow the complete sermon podcast feed</a>.' : 'Available original recordings do not include an explicitly confirmed complete sermon. A directory-ready podcast feed is not available until complete sermons and required metadata are approved.'}</p></div>` : '';
  const body = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">NAZARITE EARLY WORLD SYNAGOGUE</p><h1>${e(collectionNames[name])}</h1>${intro}</div></div><section class="news-list-section"><div class="shell">${search}${feeds}${name === 'subscribe' ? '' : name !== 'about' ? `<div class="news-resource-grid" id="resource-results">${items.map(p => card(p, '../')).join('')}</div><p class="news-empty" id="no-results"${items.length ? ' hidden' : ''}>${items.length ? 'No resources match these selections. Try another search or clear the filters.' : name === 'videos' ? 'No approved videos are published yet. Browse written and audio resources in the library.' : 'This collection has no published resources yet. Explore the full library for approved material.'}</p>` : `<h2>Published work</h2><div class="news-resource-grid">${publications.map(p => card(p, '../')).join('')}</div>`}</div></section>`;
  const dir = resolve(root, name);
  mkdirSync(dir, { recursive:true });
  writeFileSync(resolve(dir, 'index.html'), shellPage(collectionNames[name], summary, `${name}/`, body, '../', name === 'about' ? publications : items));
}
writeFileSync(resolve(root, '404.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#341c2b"><title>Page not found | NEWS</title><link rel="icon" href="/news-ministry/assets/ministry-logo.webp"><link rel="stylesheet" href="/news-ministry/styles.css"></head><body><a class="skip-link" href="#main">Skip to main content</a>${navigation('/news-ministry/', 'unknown')}<main id="main" class="error-page"><div class="error-content"><img src="/news-ministry/assets/ministry-logo.webp" alt="NEWS ministry crest" width="96" height="96"><p class="section-label">NAZARITE EARLY WORLD SYNAGOGUE</p><h1>Page not found.</h1><p>This page may have moved. Return to the ministry home page to continue reading and listening.</p><a class="button button-primary" href="/news-ministry/">Return to NEWS <span aria-hidden="true">↗</span></a></div></main>${footer('/news-ministry/')}<script src="/news-ministry/script.js" defer></script></body></html>\n`);
const urls = ['', ...collectionPaths, ...publications.map(p => p.url), ...research.paths].map(path => `  <url><loc>${e(absolute(path))}</loc></url>`).join('\n');
writeFileSync(resolve(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
generateFeeds(publications);
generatePodcast(publications);
console.log(`Built ${publications.length} publications and ${publications.length} library cards.`);
