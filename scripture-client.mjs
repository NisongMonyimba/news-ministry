let registry = [];
export function configureBooks(books) { registry = books; }
export function parseQuery(value) {
  const input = String(value || '').trim().replace(/\s+/g,' ');
  const candidates = registry.flatMap(book => [book.name,...book.abbreviations].map(alias => ({book,alias}))).sort((a,b)=>b.alias.length-a.alias.length);
  for (const {book,alias} of candidates) {
    const name = alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ','\\s+');
    const m = new RegExp(`^${name}\\.?\\s+(\\d{1,3})(?::(\\d{1,3})(?:\\s*[-–]\\s*(?:(\\d{1,3}):)?(\\d{1,3}))?)?$`,'i').exec(input);
    if (!m) continue;
    const chapter=Number(m[1]), verse=m[2] ? Number(m[2]) : 1;
    const endChapter=m[4] ? Number(m[3] || chapter) : chapter;
    const endVerse=m[4] ? Number(m[4]) : (m[2] ? verse : book.verseCounts[chapter-1]);
    if (chapter<1 || chapter>book.verseCounts.length || endChapter<chapter || endChapter>book.verseCounts.length || verse<1 || verse>book.verseCounts[chapter-1] || endVerse<1 || endVerse>book.verseCounts[endChapter-1]) return {error:'Invalid chapter or verse'};
    const ordinal=(c,v)=>book.verseCounts.slice(0,c-1).reduce((a,b)=>a+b,0)+v;
    const start=ordinal(chapter,verse),end=ordinal(endChapter,endVerse);
    if (end<start) return {error:'Reversed verse range'};
    return {bookId:book.id,start,end};
  }
  return null;
}
export function referenceMatches(record,query) {
  return record.references?.some(ref => ref.bookId===query.bookId && ref.ranges.some(range => range.start<=query.end && query.start<=range.end)) || false;
}
