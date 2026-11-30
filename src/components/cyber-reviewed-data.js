import { reportingDay } from './cyber-reporting-data.js';

export function readReviewedCases(root = document) {
  return Array.from(root.querySelectorAll('[data-national-list] [data-brief]'), node => JSON.parse(node.textContent));
}

export function withReviewedCases(archive, cases) {
  let asOf = reportingDay(archive.generatedAt);
  const reviewed = cases.map(c => {
    asOf = [asOf, reportingDay(c.lastUpdated)].sort().at(-1);
    return {id:c.id, date:c.date, title:c.title, sourceId:'reviewed', source:'DAL-X reviewed coverage',
      kind:'incident', topic:c.topic, evidence:c.evidence, url:c.sources[0]?.url};
  });
  // Count one entry at its first disclosure. Timeline changes do not create a new entry.
  return {...archive, generatedAt:asOf, items:[...archive.items.filter(r => r.kind !== 'incident'), ...reviewed]};
}
