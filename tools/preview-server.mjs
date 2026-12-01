import { createServer } from 'node:http';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, loadPublications, validate, resourcePath } from './publications.mjs';
import {researchData,topicsFor} from './research.mjs';
import {readFileSync,existsSync} from 'node:fs';

const id = process.argv[2];
const records = validate(loadPublications({ includePrivate: true }));
const selected = records.find(p => p.id === id);
if (!selected) throw new Error(`Publication not found: ${id}`);
const prefix = '/news-ministry/';
const port = Number(process.env.NEWS_PREVIEW_PORT || 8000);
const allowed = new Set(['index.html', 'gospel.html', '404.html', 'styles.css', 'script.js', 'analytics.js', 'library-filter.mjs', 'scripture-client.mjs', 'scripture-core.mjs', 'research-browser.mjs', 'robots.txt', 'sitemap.xml', 'content/catalog.json', 'content/search-index.json', 'content/biblical-books.json', 'content/scripture-index.json', 'content/topic-index.json', 'content/related-publications.json', 'content/research-pages.json', ...['teachings','bible-studies','audio-sermons','worship','resources','videos','subscribe','about'].map(name => `${name}/index.html`), `preview/${id}/index.html`]);
const publicRecords = records.filter(p => p._file.startsWith('content/publications/') && p.status === 'published' && p.approved === true);
const research = researchData(publicRecords);
const topics = topicsFor(publicRecords);
const expectedResearch = new Set(['scripture/','topics/','study-tools/',...new Set(research.publications.flatMap(p => p.references.filter(r => r.approval === 'editorially-declared').map(r => `scripture/books/${r.bookId}/`))),...topics.filter(t => t.publications.length).map(t => `topics/${t.id}/`)]);
const manifest = JSON.parse(readFileSync(resolve(root,'content/research-pages.json'),'utf8'));
if (!Array.isArray(manifest) || manifest.length !== expectedResearch.size || new Set(manifest).size !== manifest.length || manifest.some(path => !expectedResearch.has(path))) throw new Error('Invalid public research manifest');
for (const path of manifest) allowed.add(`${path}index.html`);
for (const group of ['all','teachings','studies','sermons','worship']) for (const format of ['rss','atom']) allowed.add(`feeds/${group}.${format}.xml`);
if (existsSync(resolve(root,'feeds/podcast.xml'))) allowed.add('feeds/podcast.xml');
for (const p of publicRecords) for (const format of ['landscape','square','portrait','whatsapp','youtube',...(p.scriptureQuote ? ['scripture'] : [])]) allowed.add(`social-art/${p.id}/${format}.png`);
const selectedMedia = new Set();
let trackedAssets = '';
try { trackedAssets = execFileSync('git', ['ls-files', 'assets'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* Standalone preview fixtures may not be Git repositories. */ }
for (const path of trackedAssets.split('\n').filter(Boolean)) allowed.add(path);
for (const p of publicRecords) allowed.add(`${p.url}index.html`);
for (const field of ['artwork', 'thumbnail', 'audio', 'worshipAudio', 'pdf', 'infographic']) {
  const value = ['artwork', 'thumbnail'].includes(field) ? selected[field]?.path : selected[field];
  for (const path of value == null ? [] : Array.isArray(value) ? value : [value]) {
    resourcePath(path, field, id, { publicBuild: selected.status === 'published' });
    allowed.add(path);
    selectedMedia.add(path);
  }
}
const mime = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', xml: 'application/xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', mp3: 'audio/mpeg', ogg: 'audio/ogg', pdf: 'application/pdf', m4a: 'audio/mp4', wav: 'audio/wav' };
createServer((request, response) => {
  if (request.headers.host !== `127.0.0.1:${port}`) { response.writeHead(400, { 'Cache-Control': 'no-store' }).end(); return; }
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
  let path;
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith(prefix)) throw new Error('outside prefix');
    path = decodeURIComponent(url.pathname.slice(prefix.length));
    if (path === '' || path.endsWith('/')) path += 'index.html';
    if (!/^[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').some(x => x === '.' || x === '..')) throw new Error('unsafe path');
    if (!allowed.has(path)) throw new Error('not allowed');
    const full = resolve(root, path);
    const real = realpathSync(full);
    if (!real.startsWith(root + sep)) throw new Error('outside repository');
    if (path.startsWith('assets/') && (!real.startsWith(resolve(root, 'assets') + sep) || !full.startsWith(resolve(root, 'assets') + sep))) throw new Error('private asset');
    if (path.startsWith('assets/') && real !== full && !selectedMedia.has(path)) throw new Error('unauthorized asset symlink');
    if (!path.startsWith('assets/') && !selectedMedia.has(path) && real !== full) throw new Error('symlink');
    const size = statSync(full);
    if (!size.isFile()) throw new Error('not a file');
    response.writeHead(200, { 'Content-Type': mime[path.split('.').pop()] || 'application/octet-stream', 'Content-Length': size.size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    if (request.method === 'HEAD') response.end(); else createReadStream(full).pipe(response);
  } catch { response.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}${prefix}preview/${id}/`));
