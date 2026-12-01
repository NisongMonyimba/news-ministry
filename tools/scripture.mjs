import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');

export const registry = JSON.parse(readFileSync(resolve(root, 'content/biblical-books.json'), 'utf8'));
export const books = registry.books;
const aliases = new Map();
const key = value => String(value).toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
for (const book of books) {
  for (const name of [book.name, ...book.abbreviations]) {
    const alias = key(name);
    if (aliases.has(alias) && aliases.get(alias) !== book) throw new Error(`Ambiguous biblical book alias: ${name}`);
    aliases.set(alias, book);
  }
}
export function validateRegistry() {
  if (new Set(books.map(b => b.id)).size !== books.length) throw new Error('Duplicate biblical book ID');
  for (const [index, book] of books.entries()) {
    if (!/^[a-z0-9-]+$/.test(book.id) || book.order !== index + 1 || !['old', 'new'].includes(book.testament) || !Array.isArray(book.verseCounts) || !book.verseCounts.length || book.verseCounts.some(n => !Number.isInteger(n) || n < 1)) throw new Error(`Invalid biblical book: ${book.name}`);
  }
  return books.length;
}
export function bookFor(value) { return aliases.get(key(value)) || null; }
const aliasPattern = [...aliases.keys()].sort((a,b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s+')).join('|');
const head = new RegExp(`^(${aliasPattern})\\.?\\s+(.*)$`, 'i');
const scan = new RegExp(`\\b(${aliasPattern})\\.?\\s+(\\d{1,3}(?::\\d{1,3}(?:\\s*[-–]\\s*(?:\\d{1,3}:)?\\d{1,3})?)?(?:\\s*,\\s*(?:\\d{1,3}:)?\\d{1,3}(?:\\s*[-–]\\s*(?:\\d{1,3}:)?\\d{1,3})?)*)`, 'gi');
function point(book, chapter, verse) {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.verseCounts.length) throw new Error(`${book.name}: invalid chapter ${chapter}`);
  if (!Number.isInteger(verse) || verse < 1 || verse > book.verseCounts[chapter - 1]) throw new Error(`${book.name} ${chapter}: invalid verse ${verse}`);
  return book.verseCounts.slice(0,chapter - 1).reduce((a,b) => a + b,0) + verse;
}
export function parseReference(input) {
  if (typeof input !== 'string' || input.length > 240) throw new Error('Invalid Scripture reference');
  const match = head.exec(input.trim());
  if (!match) throw new Error(`Unknown or missing biblical book: ${input}`);
  const book = bookFor(match[1]);
  if (!book) throw new Error(`Unknown biblical book: ${match[1]}`);
  const parts = match[2].split(/\s*,\s*/);
  if (parts.some(x => !x)) throw new Error(`Invalid Scripture reference: ${input}`);
  let contextChapter = null;
  const ranges = parts.map(part => {
    const m = /^(?:(\d{1,3}):)?(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3}):)?(\d{1,3}))?$/.exec(part);
    if (!m) throw new Error(`Invalid Scripture range: ${part}`);
    let chapter, verse, endChapter, endVerse;
    if (m[1]) { chapter = Number(m[1]); verse = Number(m[2]); contextChapter = chapter; }
    else if (contextChapter !== null) { chapter = contextChapter; verse = Number(m[2]); }
    else { chapter = Number(m[2]); verse = 1; }
    if (m[4]) { endChapter = m[3] ? Number(m[3]) : chapter; endVerse = Number(m[4]); }
    else if (m[1] || contextChapter !== null) { endChapter = chapter; endVerse = verse; }
    else { endChapter = chapter; endVerse = book.verseCounts[chapter - 1]; }
    if (!m[1] && contextChapter === null && m[4]) {
      // A bare chapter range is expressed as 1-3; its end is a chapter.
      endChapter = Number(m[4]); endVerse = book.verseCounts[endChapter - 1];
    }
    const start = point(book, chapter, verse), end = point(book, endChapter, endVerse);
    if (end < start) throw new Error(`Reversed Scripture range: ${part}`);
    return { startChapter:chapter, startVerse:verse, endChapter, endVerse, start, end };
  });
  return { original:input, bookId:book.id, book:book.name, order:book.order, ranges, normalized:`${book.name} ${parts.join(', ').replace(/\s*–\s*/g, '-')}` };
}
export function parseReferences(input) {
  if (Array.isArray(input)) return input.flatMap(parseReferences);
  return String(input).split(/\s*;\s*/).filter(Boolean).map(parseReference);
}
export function overlaps(left,right) {
  return left.bookId === right.bookId && left.ranges.some(a => right.ranges.some(b => a.start <= b.end && b.start <= a.end));
}
export function extractReferences(html, source) {
  const text = html.replace(/<[^>]*>/g, match => ' '.repeat(match.length));
  const found = [];
  for (const match of text.matchAll(scan)) {
    try {
      const reference = parseReference(match[0]);
      found.push({ ...reference, source, line:1 + html.slice(0, match.index).split('\n').length - 1, offset:match.index, relationship:'detected', approval:'editorial-review-required' });
    } catch { /* Extraction is advisory; validation of declared references is strict. */ }
  }
  return found;
}
