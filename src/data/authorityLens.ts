// Jochanni Labs analysis of where runtime authority applies in a reviewed incident, keyed by the
// permanent incident id. Written only where the disclosed facts support it; most cases have none.
// Kept apart from reviewedIncidents.json so the publishing agents never need to fill it.
import lens from './authorityLens.json';

export const LENS_CONTROLS = {
  'trigger-logic': 'Trigger logic',
  'authority-routing': 'Authority routing',
  'execution-gating': 'Execution gating',
  'decision-recording': 'Decision recording',
  'audit-evidence': 'Audit evidence',
} as const;

export type LensControl = keyof typeof LENS_CONTROLS;
export interface AuthorityLens { control: LensControl; text: string }

const all = lens as Record<string, AuthorityLens>;

export function getAuthorityLens(id: string): AuthorityLens | undefined {
  return all[id];
}
