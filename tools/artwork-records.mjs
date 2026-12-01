import { loadPublications, validate, resourcePath } from './publications.mjs';

const requested = process.argv[2];
if (requested && !/^(?:message|song|study|video)-\d{3}$/.test(requested)) throw new Error('Invalid publication ID.');
const records = validate(loadPublications(), { publicBuild: true })
  .filter(p => p.status === 'published' && p.approved === true);
for (const p of records) {
  if (p._file !== `content/publications/${p.id}/publication.json`) throw new Error(`${p.id}: metadata path does not match publication ID`);
  resourcePath(p.artwork?.path || p.thumbnail?.path || 'assets/ministry-logo.webp', 'artwork', p.id, { publicBuild: true });
}
if (requested && !records.some(p => p.id === requested)) throw new Error(`Approved published resource not found: ${requested}`);
process.stdout.write(JSON.stringify(records.filter(p => !requested || p.id === requested)));
