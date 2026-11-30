export const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(record, filters = {}) {
  const terms = normalize(filters.q).split(/\s+/).filter(Boolean);
  const corpus = normalize([record.title, record.number, record.summary, record.kind, ...record.scriptures, ...record.topics, ...record.categories, record.text].join(' '));
  return terms.every(term => corpus.includes(term))
    && (!filters.type || record.kind === filters.type)
    && (!filters.book || record.books.includes(filters.book))
    && (!filters.topic || record.topics.includes(filters.topic))
    && (!filters.category || record.categories.includes(filters.category))
    && (!filters.media || Boolean(record[filters.media.toLowerCase()]));
}
