// Groups of reviewed cases that share a vendor, a flaw, a campaign or an organization.
// Kept apart from reviewedIncidents.json, keyed by permanent incident ids.
import groups from './relatedCases.json';

export interface RelatedGroup { name: string; ids: string[] }

export function getRelatedGroups(id: string): RelatedGroup[] {
  return (groups as RelatedGroup[]).filter((g) => g.ids.includes(id));
}
