// Structured tags for reviewed incidents, kept apart from reviewedIncidents.json so the
// publishing agents never need to fill them. Keyed by the permanent incident id.
// - states: two-letter codes for where the affected organization is based or the incident
//   occurred (DC included). Empty for cross-border cases, campaigns, or when unclear.
// - sector: one of SECTORS.
// - customerData: whether customer, patient, employee or other personal data was confirmed
//   accessed or exposed ('yes'), the organization reported no indication of it ('no-evidence'),
//   or it has not been established ('unknown').
// - severity: one of SEVERITY_SCALE. An editorial judgement from public reporting, not an official rating.
// Incidents without an entry are simply untagged; nothing fails when a new card lands.
import tags from './incidentTags.json';

export const SECTORS = [
  'Healthcare', 'Financial services', 'Insurance', 'Government', 'Education',
  'Retail and hospitality', 'Technology', 'Manufacturing', 'Energy and utilities',
  'Legal and professional services', 'Transportation and logistics', 'Other',
] as const;

export const SEVERITY_SCALE = [
  { level: 'Critical', meaning: 'Disrupts critical services such as hospitals, 911, utilities or benefit payments, or confirmed exposure of sensitive data for 1 million or more people.' },
  { level: 'High', meaning: 'Confirmed theft or exposure of personal data, or a multi-day outage of public-facing services.' },
  { level: 'Medium', meaning: 'Confirmed unauthorized access or a short disruption, with data impact not yet established.' },
  { level: 'Low', meaning: 'Attempts, precautionary shutdowns, or no evidence of access or data impact.' },
] as const;

export type Sector = (typeof SECTORS)[number];
export type Severity = (typeof SEVERITY_SCALE)[number]['level'];
export type CustomerData = 'yes' | 'no-evidence' | 'unknown';
export interface IncidentTags { states: string[]; sector: Sector; customerData: CustomerData; severity?: Severity }

const all = tags as Record<string, IncidentTags>;

export function getIncidentTags(id: string): IncidentTags | undefined {
  return all[id];
}
