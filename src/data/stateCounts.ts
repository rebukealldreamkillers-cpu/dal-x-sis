// Reviewed cases per state, shared by the on-page tile map and the share images.
import reviewed from './reviewedIncidents.json';
import coverage from './stateCyberCoverage.json';
import { getIncidentTags } from './incidentTags';

// Tile grid: one equal square per jurisdiction, placed by [column, row] to keep rough geography.
export const GRID: Record<string, [number, number]> = {
  AK: [0, 0], ME: [10, 0], VT: [9, 1], NH: [10, 1],
  WA: [0, 2], ID: [1, 2], MT: [2, 2], ND: [3, 2], MN: [4, 2], IL: [5, 2], WI: [6, 2], MI: [7, 2], NY: [8, 2], RI: [9, 2], MA: [10, 2],
  OR: [0, 3], NV: [1, 3], WY: [2, 3], SD: [3, 3], IA: [4, 3], IN: [5, 3], OH: [6, 3], PA: [7, 3], NJ: [8, 3], CT: [9, 3],
  CA: [0, 4], UT: [1, 4], CO: [2, 4], NE: [3, 4], MO: [4, 4], KY: [5, 4], WV: [6, 4], VA: [7, 4], MD: [8, 4], DE: [9, 4],
  AZ: [1, 5], NM: [2, 5], KS: [3, 5], AR: [4, 5], TN: [5, 5], NC: [6, 5], SC: [7, 5], DC: [8, 5],
  OK: [3, 6], LA: [4, 6], MS: [5, 6], AL: [6, 6], GA: [7, 6],
  HI: [0, 7], TX: [3, 7], FL: [8, 7],
};
export const GRID_COLS = 11, GRID_ROWS = 8;

export const BUCKETS = [
  { label: 'None', min: 0, fill: '#2a221e', ink: '#cdc2b9' },
  { label: '1', min: 1, fill: '#5a3a28', ink: '#f4f0ec' },
  { label: '2 to 3', min: 2, fill: '#8a5234', ink: '#f4f0ec' },
  { label: '4 to 9', min: 4, fill: '#c46f3f', ink: '#1a120d' },
  { label: '10 or more', min: 10, fill: '#f29a5f', ink: '#1a120d' },
];
export const bucket = (n: number) => [...BUCKETS].reverse().find((b) => n >= b.min)!;

export const STATE_NAMES: Record<string, string> = Object.fromEntries(coverage.map((s) => [s.code, s.state]));

export function getStateCounts() {
  const counts: Record<string, number> = Object.fromEntries(Object.keys(GRID).map((code) => [code, 0]));
  let withState = 0;
  for (const c of reviewed) {
    const states = getIncidentTags(c.id)?.states ?? [];
    if (states.length) withState++;
    for (const s of states) if (s in counts) counts[s]++;
  }
  const ranked = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || STATE_NAMES[a[0]].localeCompare(STATE_NAMES[b[0]]));
  return { counts, ranked, withState, total: reviewed.length };
}
