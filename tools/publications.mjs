import { readFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, relative, sep, posix } from 'node:path';
import { createHash } from 'node:crypto';
import { parseReferences, validateRegistry } from './scripture.mjs';

export const root = resolve(import.meta.dirname, '..');
export const base = 'https://nisongmonyimba.github.io/news-ministry/';
export const states = new Set(['draft', 'under_review', 'approved', 'published', 'archived']);
const types = { artwork: ['webp', 'png', 'jpg', 'jpeg'], thumbnail: ['webp', 'png', 'jpg', 'jpeg'], infographic: ['webp', 'png', 'jpg', 'jpeg', 'pdf'], pdf: ['pdf'], audio: ['mp3', 'ogg', 'm4a', 'wav'], worshipAudio: ['mp3', 'ogg', 'm4a', 'wav'], transcription: ['html'], writtenMessage: ['html'], essay: ['html'], lyrics: ['html'] };
const locks = {
  'message-001/written.html': '8132ee55a8ef024fdabb394763217a043d9065bfb59fad7ab1370de98c8f8432',
  'message-002/essay.html': '8d680b0a918883f94f11bddecde580903bfb85f708e0a00c261e440ce00ce3e3',
  'song-001/lyrics.html': 'f30f835e3a7fec5bd8a66d0ef56a70bce0c22840dc6f87c3949e18d98df59189'
};
export const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const inside = (parent, child) => child === parent || child.startsWith(parent + sep);
const forbidden = /(?:^|[\s"'(/])(?:\.news-private|\.git|\.aws|\.env|preview|content\/drafts)(?:[\/\s"')?#]|$)/i;
const validPartialDate = value => {
  if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) return false;
  const [year,month='01',day='01'] = value.split('-');
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,value.length) === value;
};
function rejectPrivateReference(value, id) {
  let decoded = String(value).replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (_, hex, dec) => String.fromCodePoint(parseInt(hex || dec, hex ? 16 : 10))).replace(/&(?:sol|period);/gi, x => x === '&sol;' ? '/' : '.');
  try { decoded = decodeURIComponent(decoded); } catch { throw new Error(`${id}: invalid encoded reference`); }
  if (forbidden.test(decoded)) throw new Error(`${id}: private reference`);
}
export function safePath(path) {
  if (typeof path !== 'string' || !/^[a-zA-Z0-9_./-]+$/.test(path) || path.startsWith('/') || path.split('/').includes('..') || path.split('/').includes('.')) throw new Error(`Unsafe path: ${path}`);
  const full = resolve(root, path);
  if (!inside(root, full)) throw new Error(`Unsafe path: ${path}`);
  return full;
}
export function resourcePath(path, field, id, { publicBuild = false } = {}) {
  const full = safePath(path);
  if (!existsSync(full)) throw new Error(`${id}: missing file: ${path}`);
  const real = realpathSync(full);
  if (!inside(root, real)) throw new Error(`${id}: file escapes repository: ${path}`);
  const isText = ['transcription', 'writtenMessage', 'essay', 'lyrics'].includes(field);
  const publicDir = resolve(root, 'content/publications', id);
  const assetDir = resolve(root, 'assets');
  const privateDir = resolve(root, '.news-private');
  const draftsDir = resolve(root, 'content/drafts');
  const allowedPublic = isText ? inside(publicDir, full) && inside(publicDir, real) : inside(assetDir, full) && inside(assetDir, real);
  const allowedDraft = !publicBuild && (inside(privateDir, full) && inside(privateDir, real) || inside(draftsDir, full) && inside(draftsDir, real));
  if (!allowedPublic && !allowedDraft) throw new Error(`${id}: resource outside allowed directory: ${path}`);
  return full;
}
function checkFile(path, field, allowed, id, options) {
  const full = safePath(path);
  const ext = path.split('.').pop().toLowerCase();
  if (!allowed.includes(ext)) throw new Error(`${id}: unsupported file type: ${path}`);
  resourcePath(path, field, id, options);
  const bytes = readFileSync(full);
  if (ext === 'pdf' && bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error(`${id}: invalid PDF: ${path}`);
  if (ext === 'webp' && (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.subarray(8, 12).toString() !== 'WEBP')) throw new Error(`${id}: invalid WebP: ${path}`);
  if (ext === 'ogg' && bytes.subarray(0, 4).toString() !== 'OggS') throw new Error(`${id}: invalid Ogg: ${path}`);
  if (ext === 'png' && !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error(`${id}: invalid PNG: ${path}`);
  if (['jpg', 'jpeg'].includes(ext) && (bytes[0] !== 0xff || bytes[1] !== 0xd8)) throw new Error(`${id}: invalid JPEG: ${path}`);
  if (ext === 'wav' && (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.subarray(8, 12).toString() !== 'WAVE')) throw new Error(`${id}: invalid WAV: ${path}`);
  if (ext === 'm4a' && bytes.subarray(4, 8).toString() !== 'ftyp') throw new Error(`${id}: invalid M4A: ${path}`);
  if (ext === 'mp3' && bytes.subarray(0, 3).toString() !== 'ID3' && !(bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) throw new Error(`${id}: invalid MP3: ${path}`);
  const text = ext === 'html' ? readFileSync(full, 'utf8') : '';
  if (options.publicBuild) rejectPrivateReference(text, id);
  if (/—|&mdash;|&#(?:8212|x2014);/i.test(text)) throw new Error(`${id}: em dash in ${path}`);
  if (/<(?:script|iframe|object|embed|form)\b|\bon\w+\s*=|javascript:/i.test(text)) throw new Error(`${id}: unsafe HTML in ${path}`);
  for (const match of text.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi)) {
    const url = match[2];
    if (options.publicBuild) rejectPrivateReference(url, id);
    if (url.startsWith('#')) {
      if (!new RegExp(`\\bid="${url.slice(1)}"`).test(text)) throw new Error(`${id}: broken fragment link ${url} in ${path}`);
    } else if (!/^https:\/\//.test(url)) {
      if (/\\|^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//') || url.startsWith('/')) throw new Error(`${id}: unsafe link ${url} in ${path}`);
      const target = posix.normalize(posix.join(posix.dirname(path), url.split(/[?#]/)[0]));
      if (!target.startsWith('assets/') && !target.startsWith(`content/publications/${id}/`)) throw new Error(`${id}: link outside allowed directory: ${url}`);
      resourcePath(target, target.startsWith('assets/') ? 'artwork' : field, id, options);
    }
  }
  const key = path.replace('content/publications/', '');
  if (locks[key] && createHash('sha256').update(readFileSync(full)).digest('hex') !== locks[key]) throw new Error(`${id}: approved source changed: ${path}`);
  return text;
}
export function loadPublications({ includePrivate = false } = {}) {
  const dir = resolve(root, 'content/publications');
  const paths = readdirSync(dir, { withFileTypes: true }).filter(x => x.isDirectory() && x.name !== 'TEMPLATE').map(x => `content/publications/${x.name}/publication.json`);
  if (includePrivate) {
    const privateDir = resolve(root, '.news-private');
    if (existsSync(privateDir)) paths.push(...readdirSync(privateDir).filter(x => x.endsWith('.json')).map(x => `.news-private/${x}`));
  }
  return paths.sort().map(path => {
    const full = safePath(path);
    const real = realpathSync(full);
    const expected = path.startsWith('.news-private/') ? resolve(root, '.news-private') : resolve(root, 'content/publications');
    if (!inside(expected, real)) throw new Error(`Metadata outside allowed directory: ${path}`);
    return { ...JSON.parse(readFileSync(full, 'utf8')), _file: path };
  });
}
export function validate(records, { publicBuild = false } = {}) {
  validateRegistry();
  const translationsPath = resolve(root, 'content/translations.json');
  if (realpathSync(translationsPath) !== translationsPath) throw new Error('Translation registry must not be a symbolic link');
  const translationRegistry = JSON.parse(readFileSync(translationsPath, 'utf8'));
  if (!Array.isArray(translationRegistry.translations)) throw new Error('Invalid translation registry');
  const ids = new Set(), urls = new Set(), numbers = new Set();
  for (const p of records) {
    const id = p.id || p._file;
    for (const field of ['id', 'number', 'kind', 'title', 'summary', 'status', 'url']) if (typeof p[field] !== 'string' || !p[field].trim()) throw new Error(`${id}: required field missing: ${field}`);
    if (!/^(?:message|song|study|video)-\d{3}$/.test(p.id)) throw new Error(`${id}: invalid permanent ID`);
    if (!/^(?:MESSAGE|SONG|STUDY|VIDEO) \d{3}$/.test(p.number)) throw new Error(`${id}: invalid publication number`);
    if (p.number.toLowerCase().replace(' ', '-') !== p.id) throw new Error(`${id}: number does not match ID`);
    if (!['sermon', 'publication', 'song', 'video'].includes(p.kind)) throw new Error(`${id}: invalid kind`);
    if (!states.has(p.status)) throw new Error(`${id}: invalid status`);
    if (ids.has(p.id) || urls.has(p.url) || numbers.has(p.number)) throw new Error(`${id}: duplicate ID, URL, or number`);
    ids.add(p.id); urls.add(p.url); numbers.add(p.number);
    if (p.url !== `publications/${p.id}/`) throw new Error(`${id}: URL must match permanent ID`);
    if (p.status === 'published' && p.approved !== true) throw new Error(`${id}: publication needs explicit approval`);
    if (publicBuild && p.status !== 'published' && p._file.startsWith('content/publications/')) throw new Error(`${id}: unpublished record in public content directory`);
    if (publicBuild) rejectPrivateReference(JSON.stringify(p), id);
    for (const field of ['primaryScripture', 'additionalScriptures', 'supportingScriptures', 'discussedScriptures']) {
      const values = field === 'primaryScripture' ? (p[field] ? [p[field]] : []) : (p[field] || []);
      if (!Array.isArray(values) || values.some(v => typeof v !== 'string')) throw new Error(`${id}: invalid ${field}`);
      for (const value of values) try { parseReferences(value); } catch (error) { throw new Error(`${id}: invalid Scripture reference in ${field}: ${error.message}`); }
    }
    for (const field of ['categories', 'topics', 'related', 'additionalScriptures']) if (p[field] !== undefined && (!Array.isArray(p[field]) || p[field].some(v => typeof v !== 'string' || !v.trim()))) throw new Error(`${id}: invalid ${field}`);
    if (p.studyGuide !== undefined) {
      const guide = p.studyGuide;
      const fields = ['objectives','openingQuestions','biblicalContext','observations','interpretiveDiscussion','supportingScripture','reflectionQuestions','practicalApplication','prayerPoints','additionalReading'];
      if (!guide || typeof guide !== 'object' || Array.isArray(guide) || guide.approved !== true || typeof guide.title !== 'string' || !guide.title.trim() || !p.primaryScripture) throw new Error(`${id}: study guide requires approval, title and primary Scripture`);
      if (Object.keys(guide).some(key => !['approved','title',...fields].includes(key))) throw new Error(`${id}: unauthorized study guide field`);
      for (const field of fields) if (guide[field] !== undefined && (!Array.isArray(guide[field]) || guide[field].some(v => typeof v !== 'string' || !v.trim()))) throw new Error(`${id}: invalid study guide ${field}`);
      for (const value of guide.supportingScripture || []) try { parseReferences(value); } catch (error) { throw new Error(`${id}: invalid study guide Scripture: ${error.message}`); }
    }
    if (p.researchReferences !== undefined) {
      if (!Array.isArray(p.researchReferences)) throw new Error(`${id}: invalid researchReferences`);
      for (const citation of p.researchReferences) {
        if (!citation || !['biblical','book','article','historical-document','commentary','lexicon','dictionary','external-resource'].includes(citation.type) || citation.approved !== true || typeof citation.title !== 'string' || !citation.title.trim()) throw new Error(`${id}: invalid approved research citation`);
        if (Object.keys(citation).some(key => !['type','approved','title','reference','author','date','publisher','doi','isbn','url','accessed','editorialNote'].includes(key))) throw new Error(`${id}: unauthorized research citation field`);
        for (const key of ['reference','author','date','publisher','doi','isbn','url','accessed','editorialNote']) if (citation[key] !== undefined && (typeof citation[key] !== 'string' || !citation[key].trim())) throw new Error(`${id}: invalid research citation ${key}`);
        if (citation.type !== 'biblical' && citation.reference !== undefined) throw new Error(`${id}: nonbiblical citation cannot declare Scripture`);
        if (citation.type === 'biblical') { if (!citation.reference) throw new Error(`${id}: biblical citation needs reference`); try { parseReferences(citation.reference); } catch (error) { throw new Error(`${id}: ${error.message}`); } }
        if (citation.url && !/^https:\/\/[^\s<>"']+$/.test(citation.url)) throw new Error(`${id}: invalid research citation URL`);
        if (citation.doi && !/^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(citation.doi)) throw new Error(`${id}: invalid DOI`);
        if (citation.isbn && !/^(?:97[89])?\d{9}[\dX]$/.test(citation.isbn.replaceAll('-', ''))) throw new Error(`${id}: invalid ISBN`);
        if (citation.date && !validPartialDate(citation.date)) throw new Error(`${id}: invalid citation date`);
        if (citation.accessed && (citation.accessed.length !== 10 || !validPartialDate(citation.accessed))) throw new Error(`${id}: invalid access date`);
        for (const value of Object.values(citation)) if (typeof value === 'string' && /<|>|javascript:|(?:^|[\\/])(?:\.news-private|\.git|\.aws|\.env|content\/drafts|preview)(?:[\\/]|$)/i.test(value)) throw new Error(`${id}: unsafe research citation`);
      }
    }
    if (p.sourceCitations !== undefined) {
      if (!Array.isArray(p.sourceCitations)) throw new Error(`${id}: invalid source citations`);
      for (const citation of p.sourceCitations) if (!citation || Object.keys(citation).some(key => !['sourceField','referenceIndex','locator'].includes(key)) || !['writtenMessage','essay','lyrics','transcription'].includes(citation.sourceField) || !p[citation.sourceField] || !Number.isInteger(citation.referenceIndex) || citation.referenceIndex < 0 || citation.referenceIndex >= (p.researchReferences || []).length || typeof citation.locator !== 'string' || !citation.locator.trim() || /<|>|javascript:|(?:^|[\\/])(?:\.news-private|\.git|content\/drafts)/i.test(citation.locator)) throw new Error(`${id}: invalid source citation`);
    }
    if (p.scriptureQuote) {
      const q = p.scriptureQuote;
      const translation = translationRegistry.translations.find(t => t.id === q.translationId);
      if (!translation || translation.approvedForNewQuotations !== true || !translation.name || !translation.abbreviation || !translation.copyrightStatus || !translation.sourceAttribution || !translation.permissions) throw new Error(`${id}: Scripture quotation needs a verified translation and quotation permission`);
      if (q.approved !== true || !q.text || !q.reference || ![p.primaryScripture, ...(p.additionalScriptures || [])].includes(q.reference) || !['writtenMessage', 'essay', 'lyrics', 'transcription'].some(field => p[field] && readFileSync(resourcePath(p[field], field, id, { publicBuild: true }), 'utf8').includes(q.text))) throw new Error(`${id}: Scripture graphic requires an approved exact quotation in public source and a listed reference`);
    }
    for (const [field, allowed] of Object.entries(types)) {
      const value = field === 'artwork' || field === 'thumbnail' ? p[field]?.path : p[field];
      if (value == null) continue;
      for (const path of Array.isArray(value) ? value : [value]) checkFile(path, field, allowed, id, { publicBuild: publicBuild || p.status === 'published' });
    }
    for (const field of ['artwork', 'thumbnail']) if (p[field] && (!p[field].alt || !Number.isInteger(p[field].width) || !Number.isInteger(p[field].height) || p[field].width < 1 || p[field].height < 1)) throw new Error(`${id}: invalid ${field} dimensions or alternative text`);
    if (p.youtube && !/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(p.youtube) && !/^https:\/\/youtu\.be\/[A-Za-z0-9_-]{11}$/.test(p.youtube)) throw new Error(`${id}: invalid YouTube URL`);
    if (p.youtube && (p.videoVerified !== true || !p.videoDescription || !p.thumbnail)) throw new Error(`${id}: public video needs verified URL, approved description and thumbnail`);
    if (p.videoDuration && !/^P(?:T(?=\d)(?:(?:\d+H)?(?:\d+M)?(?:\d+S)?))$/.test(p.videoDuration)) throw new Error(`${id}: invalid ISO 8601 video duration`);
    if (p.audioDuration && !/^\d{1,3}:\d{2}:\d{2}$/.test(p.audioDuration)) throw new Error(`${id}: invalid audio duration`);
    if (p.explicit !== undefined && typeof p.explicit !== 'boolean') throw new Error(`${id}: explicit classification must be boolean`);
    if (p.recordingClassification !== undefined && !['excerpt', 'complete_sermon', 'unknown'].includes(p.recordingClassification)) throw new Error(`${id}: invalid recording classification`);
    if (p.completeSermon !== undefined && (typeof p.completeSermon !== 'boolean' || (p.completeSermon && p.recordingClassification !== 'complete_sermon') || (!p.completeSermon && p.recordingClassification === 'complete_sermon'))) throw new Error(`${id}: completeSermon conflicts with recording classification`);
    for (const field of ['recordedAt', 'publishedAt', 'videoPublishedAt']) if (p[field] !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(p[field]) || Number.isNaN(Date.parse(p[field])) || new Date(p[field]).toISOString().slice(0, 10) !== p[field])) throw new Error(`${id}: invalid ${field}`);
    if (p.publishedAtInstant !== undefined && (!p.publishedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(p.publishedAtInstant) || Number.isNaN(Date.parse(p.publishedAtInstant)) || p.publishedAtInstant.slice(0, 10) !== p.publishedAt)) throw new Error(`${id}: invalid publishedAtInstant`);
    if (/—|&mdash;|&#(?:8212|x2014);/i.test(JSON.stringify(p))) throw new Error(`${id}: em dash in metadata`);
    if (p.status === 'published' && ![p.writtenMessage, p.essay, p.lyrics, p.transcription, p.youtube].some(Boolean)) throw new Error(`${id}: no approved public content`);
  }
  for (const p of records) for (const id of p.related || []) if (!ids.has(id) || id === p.id || records.find(x => x.id === id)?.status !== 'published') throw new Error(`${p.id}: invalid related publication ${id}`);
  return records;
}
