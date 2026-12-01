import {configureBooks,parseQuery,parseReferences,referenceMatches} from './scripture-client.mjs';

const form=document.getElementById('scripture-search');
const study=document.getElementById('study-resources');
const buttons=[...document.querySelectorAll('[data-study-save],[data-study-read]')];
const needsBooks=Boolean(form || document.getElementById('study-reference-form'));
let books=[];
if(needsBooks) {
  try { const response=await fetch(new URL('./content/biblical-books.json',import.meta.url)); if(!response.ok) throw new Error(); books=(await response.json()).books; configureBooks(books); }
  catch { const status=document.getElementById('scripture-search-status') || document.getElementById('study-status'); if(status) status.textContent='Scripture reference data is unavailable.'; }
}
if(form) {
  const input=document.getElementById('scripture-query'),status=document.getElementById('scripture-search-status'),results=document.getElementById('scripture-results');
  const params=new URLSearchParams(location.search); if(params.has('reference')) input.value=params.get('reference');
  let index=null;
  async function search() {
    results.replaceChildren();
    if(!books.length) return;
    const query=parseQuery(input.value);
    if(!query || query.error) {status.textContent=query?.error || 'Enter a biblical book, chapter, and optional verse.';return;}
    try {
      index ||= await fetch(new URL('./content/scripture-index.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error();return r.json()});
      const found=index.publications.filter(p=>referenceMatches(p,query));
      status.textContent=`${found.length} ${found.length===1?'resource':'resources'} found. Detected mentions need editorial verification.`;
      for(const item of found) {
        const article=document.createElement('article');article.className='news-search-result';
        const link=document.createElement('a');link.href=new URL(item.url,new URL('./',import.meta.url)).href;link.textContent=item.title;
        const note=document.createElement('p');note.textContent=item.references.filter(ref=>query.references.some(q=>ref.bookId===q.bookId && ref.ranges.some(range=>q.ranges.some(r=>range.start<=r.end && r.start<=range.end)))).map(ref=>`${ref.original} · ${ref.approval==='editorially-declared'?'Declared '+ref.relationship:'Detected in approved writing; review pending'}`).join('; ');
        article.append(link,note);results.append(article);
      }
      const url=new URL(location.href);url.searchParams.set('reference',input.value);history.replaceState(null,'',url);
    } catch {status.textContent='Search is temporarily unavailable.';}
  }
  form.addEventListener('submit',event=>{event.preventDefault();search()});
  if(input.value) search();
}
const storageKey='news-personal-study-v1';
const empty=()=>({bookmarks:[],read:[],references:[],notes:''});
function load(){
  try {
    const raw=JSON.parse(localStorage.getItem(storageKey)||'{}');
    if(!raw || typeof raw!=='object' || Array.isArray(raw)) return empty();
    const ids=value=>Array.isArray(value)?[...new Set(value.filter(x=>typeof x==='string' && /^(?:message|song|study|video)-\d{3}$/.test(x)))].slice(0,500):[];
    const references=Array.isArray(raw.references)?[...new Set(raw.references.filter(x=>{
      if(typeof x!=='string' || x.length>240) return false;
      try {parseReferences(x);return true}catch{return false}
    }))].slice(0,500):[];
    return {bookmarks:ids(raw.bookmarks),read:ids(raw.read),references,notes:typeof raw.notes==='string'?raw.notes.slice(0,100000):''};
  } catch {return empty()}
}
function save(data){try{localStorage.setItem(storageKey,JSON.stringify(data));return true}catch{return false}}
for(const button of buttons){const field=button.dataset.studySave?'bookmarks':'read';const id=button.dataset.studySave||button.dataset.studyRead;if(load()[field].includes(id)){button.textContent=field==='bookmarks'?'Bookmarked on this device':'Marked as read on this device';button.setAttribute('aria-pressed','true')}}
for(const button of buttons) button.addEventListener('click',()=>{
  const id=button.dataset.studySave||button.dataset.studyRead;
  const field=button.dataset.studySave?'bookmarks':'read';
  const data=load();if(!data[field].includes(id))data[field].push(id);
  button.textContent=field==='bookmarks'?'Bookmarked on this device':'Marked as read on this device';
  button.setAttribute('aria-pressed','true');
  if(!save(data))button.textContent='Browser storage is unavailable';
});
if(study) {
  const refList=document.getElementById('study-references'),notes=document.getElementById('study-notes'),status=document.getElementById('study-status');
  function removeButton(field,value){const button=document.createElement('button');button.type='button';button.textContent='Remove';button.setAttribute('aria-label',`Remove ${field==='bookmarks'?'resource':'reference'} ${value}`);button.addEventListener('click',()=>{const data=load();data[field]=data[field].filter(x=>x!==value);status.textContent=save(data)?'Removed from this browser.':'Browser storage is unavailable.';render()});return button}
  function render(){const data=load();notes.value=data.notes;study.replaceChildren();refList.replaceChildren();
    for(const id of data.bookmarks){const li=document.createElement('li');const a=document.createElement('a');a.href=`../publications/${id}/`;a.textContent=id;li.append(a,document.createTextNode(data.read.includes(id)?' · Read ': ' '),removeButton('bookmarks',id));study.append(li)}
    for(const value of data.references){const li=document.createElement('li');li.append(document.createTextNode(value+' '),removeButton('references',value));refList.append(li)}
    if(!data.bookmarks.length)study.textContent='No saved resources yet.';
    if(!data.references.length)refList.textContent='No saved references yet.';
  }
  render();
  document.getElementById('study-reference-form').addEventListener('submit',event=>{event.preventDefault();const input=document.getElementById('saved-reference');let parsed;try{parsed=parseReferences(input.value)}catch(error){status.textContent=error.message;return}if(!parsed.length){status.textContent='Enter a valid Scripture reference.';return}const data=load();const normalized=parsed.map(ref=>ref.normalized).join('; ');if(!data.references.includes(normalized))data.references.push(normalized);const saved=save(data);status.textContent=saved?'Reference saved on this device.':'Browser storage is unavailable.';if(saved)input.value='';render()});
  notes.addEventListener('input',()=>{const data=load();data.notes=notes.value;status.textContent=save(data)?'Notes saved on this device.':'Browser storage is unavailable.'});
  document.getElementById('export-study').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(load(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='news-personal-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
  document.getElementById('clear-study').addEventListener('click',()=>{if(!confirm('Remove all NEWS personal study information from this browser?'))return;try{localStorage.removeItem(storageKey);status.textContent='All local study information removed.'}catch{status.textContent='Browser storage is unavailable.'}render()});
}
