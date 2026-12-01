import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { root, loadPublications, validate } from './publications.mjs';
import { abs, podcastIssues } from './distribution.mjs';
import { parseReferences, validateRegistry } from './scripture.mjs';
import { researchData, topicsFor, relatedFor } from './research.mjs';

const [command, id] = process.argv.slice(2);
const usage = 'Usage: npm run publish -- <create|validate|list|preview|media|build|readiness|seo|feeds|podcast|social|artwork|package|package-preview|links|endpoints|distribution-readiness|scripture-validate|scripture-index|scripture-verify|books-validate|topics-validate|study-guides-validate|research-references-validate|related-inspect|research-readiness|research-artifacts-verify> [publication-id or reference]';
function records() { return validate(loadPublications({ includePrivate: true })); }
function one() {
  if (!id) throw new Error('Publication ID is required.');
  const p = records().find(x => x.id === id);
  if (!p) throw new Error(`Publication not found: ${id}`);
  return p;
}
function approved() { return validate(loadPublications(), { publicBuild: true }).filter(p => p.status === 'published' && p.approved === true); }
function runAudit(section) {
  const result = spawnSync('python3', [resolve(root, 'tools/audit-distribution.py'), section], { stdio: 'inherit' });
  if (result.status) process.exitCode = result.status || 1;
}
function packageFor(p) {
  if (p.status !== 'published' || p.approved !== true) throw new Error(`${p.id}: distribution package requires an approved published resource.`);
  const out = resolve(root, '.news-private/distribution', p.id);
  mkdirSync(out, { recursive: true });
  const url = abs(p.url);
  const artwork = ['landscape', 'square', 'portrait', 'whatsapp', 'youtube', 'scripture'].map(kind => `social-art/${p.id}/${kind}.png`).filter(path => existsSync(resolve(root, path))).map(path => abs(path));
  const manifest = { id: p.id, permanentUrl: url, title: p.title, approvedSummary: p.summary, primaryScripture: p.primaryScripture || null, additionalScriptures: p.additionalScriptures || [], originalRecordingLinks: (p.audio || []).map(abs), pdfDownloadLinks: p.pdf ? [abs(p.pdf)] : [], infographicLinks: p.infographic ? [abs(p.infographic)] : [], videoLink: p.youtube || null, topics: p.topics || [], categories: p.categories || [], keywords: [...new Set([...(p.topics || []), ...(p.categories || []), p.primaryScripture].filter(Boolean))], availableSocialArtwork: artwork, available: { written: Boolean(p.writtenMessage), study: Boolean(p.essay), lyrics: Boolean(p.lyrics), audio: Boolean(p.audio?.length), pdf: Boolean(p.pdf), infographic: Boolean(p.infographic), video: Boolean(p.youtube) } };
  writeFileSync(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const refs = [p.primaryScripture, ...(p.additionalScriptures || [])].filter(Boolean).join(', ');
  const captions = `# Editorial drafts for ${p.id}\n\nReview each caption before external publication.\n\n## Suggested social caption\n\n${p.title}\n\n${p.summary}\n${refs ? `\nScripture: ${refs}\n` : ''}\n${url}\n\n## WhatsApp sharing text\n\n${p.title}: ${p.summary} ${url}\n\n## Email sharing text\n\nSubject: ${p.title}\n\n${p.summary}\n${url}\n\n## YouTube description draft\n\n${p.title}\n${p.summary}\n${refs ? `Scripture references: ${refs}\n` : ''}Publication: ${url}\n${p.audio?.length ? `Original audio: ${abs(p.audio[0])}\n` : ''}${p.pdf ? `PDF: ${abs(p.pdf)}\n` : ''}\n`;
  writeFileSync(resolve(out, 'captions.md'), captions);
  return out;
}
try {
  if (command === 'create') {
    if (!id || !/^(?:message|song|study|video)-\d{3}$/.test(id)) throw new Error('Use an ID such as message-003 or song-002.');
    if (loadPublications({ includePrivate: true }).some(p => p.id === id)) throw new Error(`ID already exists: ${id}`);
    const dir = resolve(root, '.news-private');
    mkdirSync(dir, { recursive: true });
    const kind = id.startsWith('song') ? 'song' : id.startsWith('video') ? 'video' : id.startsWith('study') ? 'publication' : 'sermon';
    const number = id.split('-')[0].toUpperCase() + ' ' + id.split('-')[1];
    const draft = { id, number, kind, title: 'Replace with approved title', summary: 'Replace with approved summary', status: 'draft', approved: false, url: `publications/${id}/`, categories: [], topics: [] };
    writeFileSync(resolve(dir, `${id}.json`), JSON.stringify(draft, null, 2) + '\n', { flag: 'wx' });
    console.log(`Created ignored local draft: .news-private/${id}.json`);
  } else if (command === 'validate') {
    if (id) one(); else records();
    console.log(id ? `Valid: ${id}` : 'All publication metadata and files are valid.');
  } else if (command === 'scripture-validate') {
    if (!id) throw new Error('Provide a Scripture reference in quotes.');
    for (const ref of parseReferences(id)) console.log(`${ref.normalized} [${ref.bookId}] ${ref.ranges.map(r => `${r.startChapter}:${r.startVerse}-${r.endChapter}:${r.endVerse}`).join(', ')}`);
  } else if (command === 'books-validate') {
    console.log(`Validated ${validateRegistry()} biblical books.`);
  } else if (command === 'topics-validate') {
    console.log(`Validated ${topicsFor(approved()).length} registered topics.`);
  } else if (command === 'study-guides-validate' || command === 'research-references-validate') {
    const items = approved();
    console.log(`Validated ${items.filter(p => command === 'study-guides-validate' ? p.studyGuide : p.researchReferences?.length).length} approved ${command === 'study-guides-validate' ? 'study guides' : 'research reference lists'}.`);
  } else if (command === 'related-inspect') {
    const items = approved(), relationships = relatedFor(items,researchData(items));
    if (id && !items.some(p => p.id === id)) throw new Error(`Published publication not found: ${id}`);
    for (const p of id ? [items.find(p => p.id === id)].filter(Boolean) : items) for (const item of relationships[p.id]) console.log(`${p.id} -> ${item.id}: ${item.reason}`);
  } else if (['scripture-index','scripture-verify','research-readiness','research-artifacts-verify'].includes(command)) {
    const items = approved(), index = researchData(items), topics = topicsFor(items);
    if (command === 'scripture-index') {
      const result=spawnSync(process.execPath,[resolve(root,'tools/build.mjs')],{stdio:'inherit'});
      process.exitCode=result.status || 0;
    } else {
      const saved=JSON.parse(readFileSync(resolve(root,'content/scripture-index.json'),'utf8'));
      if (JSON.stringify(index)!==JSON.stringify(saved)) throw new Error('Scripture index differs from approved source. Run npm run build.');
      console.log(`Scripture index verified: ${index.publications.length} publications, ${index.publications.reduce((n,p)=>n+p.references.length,0)} reference occurrences, ${topics.filter(t=>t.publications.length).length} active topics.`);
      if (command === 'research-artifacts-verify') {
        const result=spawnSync('python3',[resolve(root,'tools/verify-generated.py')],{stdio:'inherit'});
        process.exitCode=result.status || 0;
      }
    }
  } else if (command === 'list') {
    for (const p of records()) console.log(`${p.number.padEnd(12)} ${p.status.padEnd(12)} ${p.title} [${p.id}]`);
  } else if (command === 'media') {
    const p = one();
    for (const field of ['artwork', 'thumbnail', 'audio', 'worshipAudio', 'pdf', 'infographic', 'transcription', 'writtenMessage', 'essay', 'lyrics']) {
      const v = field === 'artwork' || field === 'thumbnail' ? p[field]?.path : p[field];
      if (v) for (const path of Array.isArray(v) ? v : [v]) console.log(`${field}: ${path} ✓`);
    }
  } else if (command === 'readiness') {
    const p = one();
    const issues = [];
    if (!['approved', 'published'].includes(p.status)) issues.push('status must be approved or published');
    if (p.approved !== true) issues.push('explicit approval is required');
    if (![p.writtenMessage, p.essay, p.lyrics, p.transcription, p.youtube].some(Boolean)) issues.push('approved written content or verified public video is required');
    if (p.title === 'Replace with approved title' || p.summary === 'Replace with approved summary') issues.push('replace template metadata');
    if (issues.length) { console.error(`Not ready: ${p.id}\n- ${issues.join('\n- ')}`); process.exitCode = 1; }
    else console.log(p.status === 'published'
      ? `Published record ready: ${p.id}. Build and review the generated page.`
      : `Approved record ready: ${p.id}. Move approved files into content/publications/${p.id}/, set status to published, then build and review.`);
  } else if (command === 'build') {
    const result = spawnSync(process.execPath, [resolve(root, 'tools/build.mjs')], { stdio: 'inherit' });
    process.exitCode = result.status || 0;
  } else if (command === 'feeds') {
    const result = spawnSync(process.execPath, [resolve(root, 'tools/build.mjs')], { stdio: 'inherit' });
    if (result.status) throw new Error('Feed generation failed during build.');
    runAudit('feeds');
  } else if (['seo', 'social', 'links', 'endpoints', 'distribution-readiness'].includes(command)) {
    runAudit(command);
    if (command === 'distribution-readiness' && !process.exitCode) {
      for (const p of id ? [one()] : approved()) {
        if (p.status !== 'published' || p.approved !== true) throw new Error(`${p.id}: distribution requires an approved published resource.`);
        const missing = ['landscape', 'square', 'portrait', 'whatsapp', 'youtube'].filter(kind => !existsSync(resolve(root, `social-art/${p.id}/${kind}.png`)));
        console.log(`${missing.length ? 'INCOMPLETE' : 'READY'} ${p.id}: ${abs(p.url)}; audio=${Boolean(p.audio?.length)}; PDF=${Boolean(p.pdf)}; video=${Boolean(p.youtube)}${missing.length ? `; missing artwork: ${missing.join(', ')}` : ''}`);
        if (missing.length) process.exitCode = 1;
      }
    }
  } else if (command === 'podcast') {
    const { issues, episodes } = podcastIssues(approved());
    if (issues.length) { console.error(`Podcast is not directory-ready:\n- ${issues.join('\n- ')}`); process.exitCode = 1; }
    else console.log(`Podcast locally ready: ${episodes.length} verified complete episodes. Build the feed, then verify deployed HEAD and range responses before directory submission.`);
  } else if (command === 'artwork') {
    approved();
    const result = spawnSync('python3', [resolve(root, 'tools/social-art.py'), ...(id ? [id] : [])], { stdio: 'inherit' });
    process.exitCode = result.status || 0;
  } else if (command === 'package' || command === 'package-preview') {
    const selection = id ? [one()] : approved();
    for (const p of selection) {
      const out = packageFor(p);
      console.log(`Prepared local-only distribution package: ${out}`);
      if (command === 'package-preview') console.log(readFileSync(resolve(out, 'captions.md'), 'utf8'));
    }
  } else if (command === 'preview') {
    const p = one();
    const result = spawnSync(process.execPath, [resolve(root, 'tools/build.mjs'), id], { stdio: 'inherit' });
    if (result.status) throw new Error('Preview generation failed.');
    const server = spawn(process.execPath, [resolve(root, 'tools/preview-server.mjs'), id], { stdio: 'inherit' });
    process.on('SIGINT', () => server.kill('SIGINT'));
  } else throw new Error(usage);
} catch (error) {
  console.error(`Publishing error: ${error.message}`);
  process.exitCode = 1;
}
