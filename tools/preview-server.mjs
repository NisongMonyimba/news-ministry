import { createServer } from 'node:http';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, loadPublications, validate, resourcePath } from './publications.mjs';

const id = process.argv[2];
const records = validate(loadPublications({ includePrivate: true }));
const selected = records.find(p => p.id === id);
if (!selected) throw new Error(`Publication not found: ${id}`);
const prefix = '/news-ministry/';
const port = Number(process.env.NEWS_PREVIEW_PORT || 8000);
const allowed = new Set(['index.html', 'gospel.html', '404.html', 'styles.css', 'script.js', 'library-filter.mjs', 'robots.txt', 'sitemap.xml', 'content/catalog.json', 'content/search-index.json', 'teachings/index.html', 'bible-studies/index.html', 'audio-sermons/index.html', 'worship/index.html', 'resources/index.html', 'about/index.html', `preview/${id}/index.html`]);
const selectedMedia = new Set();
let trackedAssets = '';
try { trackedAssets = execFileSync('git', ['ls-files', 'assets'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* Standalone preview fixtures may not be Git repositories. */ }
for (const path of trackedAssets.split('\n').filter(Boolean)) allowed.add(path);
for (const p of records.filter(p => p.status === 'published' && p.approved === true)) allowed.add(`${p.url}index.html`);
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
    if (!path.startsWith('assets/') && !selectedMedia.has(path) && real !== full) throw new Error('symlink');
    const size = statSync(full);
    if (!size.isFile()) throw new Error('not a file');
    response.writeHead(200, { 'Content-Type': mime[path.split('.').pop()] || 'application/octet-stream', 'Content-Length': size.size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    if (request.method === 'HEAD') response.end(); else createReadStream(full).pipe(response);
  } catch { response.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}${prefix}preview/${id}/`));
