import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {configureBooks,bookFor,parseReference,parseReferences,overlaps} from '../scripture-core.mjs';
const root = resolve(import.meta.dirname, '..');
const registryPath = resolve(root, 'content/biblical-books.json');
if (realpathSync(registryPath) !== registryPath) throw new Error('Biblical book registry must not be a symbolic link');
export const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
export const books = registry.books;
configureBooks(books);
export {bookFor,parseReference,parseReferences,overlaps};
export function validateRegistry() {
  if (new Set(books.map(b => b.id)).size !== books.length) throw new Error('Duplicate biblical book ID');
  for (const [index, book] of books.entries()) {
    if (!/^[a-z0-9-]+$/.test(book.id) || book.order !== index + 1 || !['old','new'].includes(book.testament) || !Array.isArray(book.verseCounts) || !book.verseCounts.length || book.verseCounts.some(n => !Number.isInteger(n) || n < 1)) throw new Error(`Invalid biblical book: ${book.name}`);
  }
  return books.length;
}
const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s+');
const aliasPattern = books.flatMap(book => [book.name,...book.abbreviations]).sort((a,b) => b.length-a.length).map(escaped).join('|');
const scan = new RegExp(`\\b(${aliasPattern})\\.?\\s+\\d{1,3}(?::\\d{1,3})?(?:\\s*[-–]\\s*(?:\\d{1,3}:)?\\d{1,3})?(?:\\s*,\\s*(?:\\d{1,3}:)?\\d{1,3}(?:\\s*[-–]\\s*(?:\\d{1,3}:)?\\d{1,3})?)*`, 'gi');
export function extractReferences(html, source) {
  const plain = html.replace(/<[^>]*>/g, match => ' '.repeat(match.length));
  const found = [];
  for (const match of plain.matchAll(scan)) {
    const after = plain.slice(match.index + match[0].length);
    if (/^\s*[-–:]/.test(after) || /^\s*,\s*(?:\d|[,;:-])/.test(after) || /^[A-Za-z0-9_]/.test(after) || /[\w]/.test(plain[match.index - 1] || '')) continue;
    try {
      const reference = parseReference(match[0]);
      found.push({...reference,source,line:html.slice(0,match.index).split('\n').length,offset:match.index,relationship:'detected',approval:'editorial-review-required'});
    } catch { /* Detection remains advisory. */ }
  }
  return found;
}
