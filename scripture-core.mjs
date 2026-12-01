// Pure reference parsing shared by the build and browser.
let books = [];
let aliases = new Map();
const key = value => String(value).toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
export function configureBooks(value) {
  if (!Array.isArray(value)) throw new Error('Invalid biblical book registry');
  books = value;
  aliases = new Map();
  for (const book of books) for (const name of [book.name, ...book.abbreviations]) {
    const alias = key(name);
    if (aliases.has(alias) && aliases.get(alias) !== book) throw new Error(`Ambiguous biblical book alias: ${name}`);
    aliases.set(alias, book);
  }
}
export function bookFor(value) { return aliases.get(key(value)) || null; }
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function head(input) {
  for (const alias of [...aliases.keys()].sort((a,b) => b.length - a.length)) {
    const pattern = escape(alias).replaceAll(' ', '\\s+');
    const match = new RegExp(`^${pattern}\\.?\\s+(.+)$`, 'i').exec(input);
    if (match) return [aliases.get(alias), match[1]];
  }
  throw new Error(`Unknown or missing biblical book: ${input}`);
}
function point(book, chapter, verse) {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.verseCounts.length) throw new Error(`${book.name}: invalid chapter ${chapter}`);
  if (!Number.isInteger(verse) || verse < 1 || verse > book.verseCounts[chapter - 1]) throw new Error(`${book.name} ${chapter}: invalid verse ${verse}`);
  return book.verseCounts.slice(0, chapter - 1).reduce((a,b) => a+b, 0) + verse;
}
export function parseReference(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 240) throw new Error('Invalid Scripture reference');
  const [book, expression] = head(input.trim());
  const parts = expression.split(/\s*,\s*/);
  if (parts.some(part => !part)) throw new Error(`Invalid Scripture reference: ${input}`);
  let contextChapter = null;
  const ranges = parts.map(part => {
    const m = /^(?:(\d{1,3}):)?(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3}):)?(\d{1,3}))?$/.exec(part);
    if (!m) throw new Error(`Invalid Scripture range: ${part}`);
    const hasVerse = Boolean(m[1]) || contextChapter !== null;
    const chapter = m[1] ? Number(m[1]) : hasVerse ? contextChapter : Number(m[2]);
    const verse = hasVerse ? Number(m[2]) : 1;
    let endChapter = chapter;
    let endVerse = hasVerse ? verse : book.verseCounts[chapter - 1];
    if (m[4]) {
      endChapter = m[3] ? Number(m[3]) : hasVerse ? chapter : Number(m[4]);
      endVerse = m[3] || hasVerse ? Number(m[4]) : book.verseCounts[endChapter - 1];
    }
    const start = point(book, chapter, verse), end = point(book, endChapter, endVerse);
    if (end < start) throw new Error(`Reversed Scripture range: ${part}`);
    if (m[1]) contextChapter = chapter;
    return {startChapter:chapter,startVerse:verse,endChapter,endVerse,start,end};
  });
  return {original:input,bookId:book.id,book:book.name,order:book.order,ranges,normalized:`${book.name} ${parts.map(p => p.replace(/\s*[-–]\s*/g, '-')).join(', ')}`};
}
export function parseReferences(input) {
  if (Array.isArray(input)) return input.flatMap(parseReferences);
  if (typeof input !== 'string' || !input.trim()) throw new Error('Invalid Scripture reference');
  const parts = input.split(';');
  if (parts.some(part => !part.trim())) throw new Error(`Invalid Scripture separator: ${input}`);
  return parts.map(parseReference);
}
export function overlaps(left, right) {
  return left.bookId === right.bookId && left.ranges.some(a => right.ranges.some(b => a.start <= b.end && b.start <= a.end));
}
export function parseQuery(value) {
  const input = typeof value === 'string' ? value.trim() : '';
  if (!input) return null;
  try {
    const references = parseReferences(input);
    return {references, ...references.length === 1 ? {bookId:references[0].bookId,start:references[0].ranges[0].start,end:references[0].ranges.at(-1).end} : {}};
  } catch (error) {
    const looksLikeScripture = /\b\d{1,3}\s*:\s*\d|[,;–-]\s*\d+\s*$/.test(input) || [...aliases.keys()].some(alias => new RegExp(`^${escape(alias).replaceAll(' ', '\\s+')}\\.?\\s+\\d`, 'i').test(input));
    return looksLikeScripture ? {error:error.message} : null;
  }
}
export function referenceMatches(record, query) {
  return Boolean(query && !query.error && query.references?.some(q => record.references?.some(ref => overlaps(ref,q))));
}
