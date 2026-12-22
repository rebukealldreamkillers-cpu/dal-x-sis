// Static browse pages for reviewed cases: /cybersecurity/{severity|sector|state}/<slug>/
import reviewed from './reviewedIncidents.json';
import { getIncidentTags, SECTORS, SEVERITY_SCALE } from './incidentTags';
import { STATE_NAMES } from './stateCounts';

export type IndexKind = 'severity' | 'sector' | 'state';
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const indexUrl = (kind: IndexKind, value: string) =>
  `/cybersecurity/${kind}/${kind === 'state' ? value.toLowerCase() : slugify(value)}/`;

export interface IndexPage { kind: IndexKind; value: string; slug: string; label: string; cases: typeof reviewed }

const newestFirst = (a: (typeof reviewed)[number], b: (typeof reviewed)[number]) =>
  b.lastUpdated.localeCompare(a.lastUpdated) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title);

export function getIndexPages(): IndexPage[] {
  const pages: IndexPage[] = [];
  const add = (kind: IndexKind, value: string, label: string, match: (c: (typeof reviewed)[number]) => boolean) => {
    const cases = reviewed.filter(match).sort(newestFirst);
    if (cases.length) pages.push({ kind, value, slug: kind === 'state' ? value.toLowerCase() : slugify(value), label, cases });
  };
  for (const { level } of SEVERITY_SCALE) add('severity', level, `${level} severity`, (c) => getIncidentTags(c.id)?.severity === level);
  for (const sector of SECTORS) add('sector', sector, sector, (c) => getIncidentTags(c.id)?.sector === sector);
  for (const [code, name] of Object.entries(STATE_NAMES)) add('state', code, name, (c) => getIncidentTags(c.id)?.states.includes(code) ?? false);
  return pages;
}
