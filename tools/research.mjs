import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { root, escape as e } from './publications.mjs';
import { books, registry, parseReferences, extractReferences, overlaps } from './scripture.mjs';

const read = path => readFileSync(resolve(root,path),'utf8');
const write = (path, value) => { const target = resolve(root,path); mkdirSync(resolve(target,'..'),{recursive:true}); writeFileSync(target,value); };
const sections = ['transcription','writtenMessage','essay','lyrics'];
const strip = value => ({original:value.original,normalized:value.normalized,bookId:value.bookId,order:value.order,ranges:value.ranges});
const refLink = ref => `scripture/books/${ref.bookId}/`;
export function researchData(publications) {
  const entries = publications.map(p => {
    const references = [];
    const add = (input, relationship, source) => { for (const ref of parseReferences(input)) references.push({...strip(ref),relationship,approval:'editorially-declared',source}); };
    if (p.primaryScripture) add(p.primaryScripture,'primary','primaryScripture');
    for (const [field,relationship] of [['additionalScriptures','additional'],['supportingScriptures','supporting'],['discussedScriptures','discussed']]) for (const ref of p[field] || []) add(ref,relationship,field);
    if (p.scriptureQuote) add(p.scriptureQuote.reference,'quoted','scriptureQuote');
    for (const ref of p.studyGuide?.supportingScripture || []) add(ref,'study-guide-supporting','studyGuide.supportingScripture');
    for (const [index,citation] of (p.researchReferences || []).entries()) if (citation.type === 'biblical') add(citation.reference,'research-citation',`researchReferences[${index}]`);
    for (const field of sections) if (p[field]) references.push(...extractReferences(read(p[field]),p[field]).map(({book, ...r}) => r));
    return {id:p.id,url:p.url,title:p.title,kind:p.kind,topics:p.topics || [],categories:p.categories || [],formats:{audio:Boolean(p.audio?.length || p.worshipAudio?.length),pdf:Boolean(p.pdf),video:Boolean(p.youtube),study:Boolean(p.essay || p.studyGuide)},references};
  });
  return {convention:registry.convention,publications:entries};
}
export function topicsFor(publications) {
  if (realpathSync(resolve(root,'content/topics.json')) !== resolve(root,'content/topics.json')) throw new Error('Topic registry must not be a symbolic link');
  const registry = JSON.parse(read('content/topics.json'));
  if (!registry || Object.keys(registry).some(key => key !== 'topics') || !Array.isArray(registry.topics)) throw new Error('Invalid topic registry');
  const ids = new Set(), names = new Set();
  for (const topic of registry.topics) {
    if (!topic || typeof topic !== 'object' || Array.isArray(topic) || Object.keys(topic).some(key => !['id','name','approved','description','parents','scriptures','relatedPublications'].includes(key)) || typeof topic.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.id) || typeof topic.name !== 'string' || !topic.name.trim() || /[<>]|javascript:|(?:^|[\\/])(?:\.news-private|\.git|\.aws|\.env|content\/drafts|preview)(?:[\\/]|$)/i.test(topic.name) || topic.approved !== true || ids.has(topic.id) || names.has(topic.name) || topic.description !== undefined && (typeof topic.description !== 'string' || !topic.description.trim() || /[<>]|javascript:|(?:^|[\\/])(?:\.news-private|\.git|\.aws|\.env|content\/drafts|preview)(?:[\\/]|$)/i.test(topic.description)) || !Array.isArray(topic.parents) || topic.parents.some(x => typeof x !== 'string') || topic.scriptures !== undefined && (!Array.isArray(topic.scriptures) || topic.scriptures.some(x => typeof x !== 'string')) || topic.relatedPublications !== undefined && (!Array.isArray(topic.relatedPublications) || topic.relatedPublications.some(x => typeof x !== 'string'))) throw new Error(`Invalid topic: ${topic?.id}`);
    ids.add(topic.id); names.add(topic.name);
  }
  for (const topic of registry.topics) for (const parent of topic.parents) if (!ids.has(parent) || parent === topic.id) throw new Error(`Invalid topic parent: ${parent}`);
  const byId = new Map(registry.topics.map(t => [t.id,t]));
  const visit = (id,path=[]) => { if(path.includes(id)) throw new Error(`Topic hierarchy cycle: ${[...path,id].join(' -> ')}`); for(const parent of byId.get(id).parents) visit(parent,[...path,id]); };
  for (const topic of registry.topics) {
    visit(topic.id);
    for (const ref of topic.scriptures || []) parseReferences(ref);
    for (const id of topic.relatedPublications || []) if (!publications.some(p => p.id === id)) throw new Error(`${topic.id}: unknown related publication ${id}`);
  }
  for (const p of publications) for (const name of p.topics || []) if (!names.has(name)) throw new Error(`${p.id}: unregistered topic ${name}`);
  return registry.topics.map(t => ({id:t.id,name:t.name,approved:true,parents:[...t.parents],...(t.description === undefined ? {} : {description:t.description}),...(t.scriptures === undefined ? {} : {scriptures:[...t.scriptures]}),...(t.relatedPublications === undefined ? {} : {relatedPublications:[...t.relatedPublications]}),publications:publications.filter(p => p.topics?.includes(t.name) || t.relatedPublications?.includes(p.id)).map(p => p.id)}));
}
export function relatedFor(publications,index) {
  const entries = new Map(index.publications.map(x => [x.id,x]));
  return Object.fromEntries(publications.map(p => {
    const a = entries.get(p.id);
    const candidates = publications.filter(x => x.id !== p.id).map(x => {
      const b = entries.get(x.id);
      const explicit = p.related?.includes(x.id) || x.related?.includes(p.id);
      const declaredA = a.references.filter(r => r.approval === 'editorially-declared');
      const declaredB = b.references.filter(r => r.approval === 'editorially-declared');
      const sharedScripture = declaredA.some(r => declaredB.some(s => overlaps(r,s)));
      const sharedTopic = p.topics?.find(t => x.topics?.includes(t));
      const sharedCategory = p.categories?.find(t => x.categories?.includes(t));
      const sharedBook = declaredA.some(r => declaredB.some(s => r.bookId === s.bookId));
      const reason = explicit ? 'Editorially related publication' : sharedScripture ? 'Shared declared Scripture' : sharedTopic ? `Shared approved topic: ${sharedTopic}` : sharedCategory ? `Shared category: ${sharedCategory}` : sharedBook ? 'Biblical book overlap' : null;
      return reason ? {id:x.id,reason,rank:explicit?0:sharedScripture?1:sharedTopic?2:sharedCategory?3:4} : null;
    }).filter(Boolean).sort((a,b) => a.rank-b.rank || a.id.localeCompare(b.id));
    return [p.id,candidates];
  }));
}
export function buildResearch(publications,{shellPage,card}) {
  const index = researchData(publications);
  const topics = topicsFor(publications);
  const related = relatedFor(publications,index);
  write('content/scripture-index.json',JSON.stringify(index,null,2)+'\n');
  write('content/topic-index.json',JSON.stringify(topics,null,2)+'\n');
  write('content/related-publications.json',JSON.stringify(related,null,2)+'\n');
  const approvedBookIds = new Set(index.publications.flatMap(p => p.references.filter(r => r.approval === 'editorially-declared').map(r => r.bookId)));
  const paths = [];
  const bookList = testament => books.filter(b => b.testament === testament).map(b => {
    const count = index.publications.filter(p => p.references.some(r => r.bookId === b.id && r.approval === 'editorially-declared')).length;
    return `<li>${count ? `<a href="books/${b.id}/">${e(b.name)}</a>` : `<span>${e(b.name)}</span>`} <small>${count ? `${count} ${count === 1 ? 'resource' : 'resources'}` : 'No published NEWS resources indexed yet'}</small></li>`;
  }).join('');
  const explorer = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">SCRIPTURE RESEARCH</p><h1>Scripture Explorer</h1><p>Discover published NEWS resources by biblical passage. Declared references and mentions found in approved writing are identified separately.</p><p><a href="../topics/">Browse approved topics</a> · <a href="../bible-studies/">Bible studies</a> · <a href="../study-tools/">Personal study tools</a></p></div></div><section class="news-list-section"><div class="shell"><form id="scripture-search" class="news-search" role="search"><label for="scripture-query">Find a verse or passage</label><div class="news-search-row"><input id="scripture-query" name="reference" type="search" placeholder="For example, Galatians 1:12" autocomplete="off"><button type="submit">Find resources</button></div></form><p id="scripture-search-status" role="status" aria-live="polite"></p><div id="scripture-results" class="news-resource-grid"></div><div class="news-scripture-columns"><section><h2>Old Testament</h2><ul class="news-book-list">${bookList('old')}</ul></section><section><h2>New Testament</h2><ul class="news-book-list">${bookList('new')}</ul></section></div><p>Book and verse numbering follows a 66-book Protestant indexing convention. This is a navigation convention, not a statement of NEWS doctrine.</p></div></section>`;
  write('scripture/index.html',shellPage('Scripture Explorer','Find published NEWS resources by biblical passage.','scripture/',explorer,'../',publications)); paths.push('scripture/');
  for (const book of books.filter(b => approvedBookIds.has(b.id))) {
    const items = index.publications.filter(p => p.references.some(r => r.bookId === book.id && r.approval === 'editorially-declared'));
    const chapterNumbers = items.flatMap(p => p.references
      .filter(r => r.bookId === book.id && r.approval === 'editorially-declared')
      .flatMap(r => r.ranges.flatMap(range => Array.from(
        {length:range.endChapter-range.startChapter+1}, (_,i) => range.startChapter+i))));
    const chapters = [...new Set(chapterNumbers)].sort((a,b)=>a-b);
    const passages = items.flatMap(p => p.references.filter(r => r.bookId === book.id && r.approval === 'editorially-declared').map(r => `<li><a href="../../../${e(p.url)}">${e(r.original)}</a> <span>${e(p.title)} · ${e(r.relationship)}</span></li>`)).join('');
    const body = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">${book.testament === 'old' ? 'OLD TESTAMENT' : 'NEW TESTAMENT'}</p><h1>${e(book.name)}</h1><p>Published NEWS resources with editorially declared references to this book.</p><a href="../../">← Scripture Explorer</a></div></div><section class="news-list-section"><div class="shell"><h2>Indexed chapters</h2><p>${chapters.map(n => `<a class="news-chapter" href="../../../resources/?q=${encodeURIComponent(`${book.name} ${n}`)}">${n}</a>`).join(' ')}</p><h2>Declared passages</h2><ul>${passages}</ul><h2>Related publications</h2><div class="news-resource-grid">${items.map(p => card(publications.find(x => x.id === p.id),'../../../')).join('')}</div></div></section>`;
    write(`scripture/books/${book.id}/index.html`,shellPage(book.name,`Published NEWS resources indexed to ${book.name}.`,`scripture/books/${book.id}/`,body,'../../../',items)); paths.push(`scripture/books/${book.id}/`);
  }
  const active = topics.filter(t => t.publications.length);
  const topicBody = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">APPROVED METADATA</p><h1>Study topics</h1><p>Browse topics used in published NEWS resource metadata.</p></div></div><section class="news-list-section"><div class="shell"><ul class="news-topic-list">${active.map(t => `<li><a href="${t.id}/">${e(t.name)}</a> <small>${t.publications.length} ${t.publications.length===1?'resource':'resources'}</small></li>`).join('')}</ul></div></section>`;
  write('topics/index.html',shellPage('Study topics','Topics used in published NEWS resources.','topics/',topicBody,'../',publications));paths.push('topics/');
  for (const topic of active) {
    const items = publications.filter(p => topic.publications.includes(p.id));
    const body = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">APPROVED TOPIC</p><h1>${e(topic.name)}</h1>${topic.description ? `<p>${e(topic.description)}</p>` : ''}<a href="../">← All study topics</a></div></div><section class="news-list-section"><div class="shell">${topic.parents.length ? `<p>Parent topics: ${topic.parents.map(id => {const parent=topics.find(t => t.id === id);return parent.publications.length ? `<a href="../${e(id)}/">${e(parent.name)}</a>` : e(parent.name)}).join(', ')}</p>` : ''}${topic.scriptures?.length ? `<h2>Approved related Scripture</h2><ul>${topic.scriptures.map(ref => `<li><a href="../../scripture/?reference=${encodeURIComponent(ref)}">${e(ref)}</a></li>`).join('')}</ul>` : ''}<div class="news-resource-grid">${items.map(p => card(p,'../../')).join('')}</div></div></section>`;
    write(`topics/${topic.id}/index.html`,shellPage(topic.name,topic.description || `Published NEWS resources tagged ${topic.name}.`,`topics/${topic.id}/`,body,'../../',items));paths.push(`topics/${topic.id}/`);
  }
  const toolsBody = `<div class="news-page-hero"><div class="shell"><p class="news-kicker">BROWSER-LOCAL</p><h1>Personal study tools</h1><p>Save published resources, Scripture references, and personal notes on this device.</p></div></div><section class="news-list-section"><div class="shell"><p>Study data stays in this browser. It does not sync across devices and can be lost when browser data is cleared.</p><form id="study-reference-form"><label for="saved-reference">Save a Scripture reference</label><div class="news-search-row"><input id="saved-reference" type="text" required placeholder="Galatians 1:11-12"><button>Save reference</button></div></form><p id="study-status" role="status" aria-live="polite"></p><h2>Saved resources</h2><ul id="study-resources"></ul><h2>Saved references</h2><ul id="study-references"></ul><h2>Personal notes</h2><label for="study-notes">Notes stored only in this browser</label><textarea id="study-notes" rows="8"></textarea><div class="publication-links"><button type="button" id="export-study">Export notes</button><button type="button" id="clear-study">Remove all local study information</button></div></div></section>`;
  write('study-tools/index.html',shellPage('Personal study tools','Browser-local study bookmarks and notes.','study-tools/',toolsBody,'../',[]));paths.push('study-tools/');
  const manifest = 'content/research-pages.json';
  const previous = existsSync(resolve(root,manifest)) ? JSON.parse(read(manifest)) : [];
  for (const path of previous) if (!paths.includes(path) && /^(?:scripture\/books\/[a-z0-9-]+\/|topics\/[a-z0-9-]+\/)$/.test(path)) { const file=resolve(root,path,'index.html'); if(existsSync(file)) unlinkSync(file); }
  write(manifest,JSON.stringify(paths,null,2)+'\n');
  return {index,topics,related,paths};
}
