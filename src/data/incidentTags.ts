// Structured tags for reviewed incidents, kept apart from reviewedIncidents.json so the
// publishing agents never need to fill them. Keyed by the permanent incident id.
// - states: two-letter codes for where the affected organization is based or the incident
//   occurred (DC included). Empty for cross-border cases, campaigns, or when unclear.
// - sector: one of SECTORS.
// - customerData: whether customer, patient, employee or other personal data was confirmed
//   accessed or exposed ('yes'), the organization reported no indication of it ('no-evidence'),
//   or it has not been established ('unknown').
// Incidents without an entry are simply untagged; nothing fails when a new card lands.
import tags from './incidentTags.json';

export const SECTORS = [
  'Healthcare', 'Financial services', 'Insurance', 'Government', 'Education',
  'Retail and hospitality', 'Technology', 'Manufacturing', 'Energy and utilities',
  'Legal and professional services', 'Transportation and logistics', 'Other',
] as const;

export type Sector = (typeof SECTORS)[number];
export type CustomerData = 'yes' | 'no-evidence' | 'unknown';
export interface IncidentTags { states: string[]; sector: Sector; customerData: CustomerData }

const all = tags as Record<string, IncidentTags>;

export function getIncidentTags(id: string): IncidentTags | undefined {
  return all[id];
}
