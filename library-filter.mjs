export const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(record, filters = {}) {
  const terms = normalize(filters.q).split(/\s+/).filter(Boolean);
  const reference = parseQuery(filters.q);
  const media = Array.isArray(filters.media) ? filters.media : filters.media ? [filters.media] : [];
  const corpus = normalize([record.title, record.number, record.summary, record.kind, ...record.scriptures, ...record.topics, ...record.categories, ...(record.researchReferences || []).flatMap(c => Object.values(c).filter(x => typeof x === 'string')), record.text].join(' '));
  return (reference ? !reference.error && referenceMatches(record,reference) : terms.every(term => corpus.includes(term)))
    && (!filters.type || record.kind === filters.type)
    && (!filters.book || record.books.includes(filters.book))
    && (!filters.topic || record.topics.includes(filters.topic))
    && (!filters.category || record.categories.includes(filters.category))
    && (!filters.study || Boolean(record.studyGuide))
    && (!media.length || media.some(format => ['Audio', 'PDF', 'Video'].includes(format) && Boolean(record[format.toLowerCase()])));
}
import {parseQuery,referenceMatches,configureBooks} from './scripture-client.mjs';
export {configureBooks,parseQuery};
