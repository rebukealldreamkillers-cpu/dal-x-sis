// Data for the U.S. Cyber Incident Map, shared by the page and its share images so both show the same window and counts.
// The window is the latest 18 whole weeks ending on the newest reviewed incident date.
import reviewed from './reviewedIncidents.json';
import { getIncidentTags, SECTORS } from './incidentTags';

export const MAP_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export const MAP_WEEKS = 18;
const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

// [day, states, severity index (4 = untagged), sector index (-1 = untagged), ai flag, title, id]
export type MapEvent = [number, string[], number, number, number, string, string];

function build() {
  const end = reviewed.reduce((m, c) => (c.date > m ? c.date : m), '');
  const startMs = toMs(end) - (MAP_WEEKS * 7 - 1) * DAY;
  const start = new Date(startMs).toISOString().slice(0, 10);
  const events: MapEvent[] = reviewed
    .filter((c) => c.date >= start)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => {
      const t = getIncidentTags(c.id);
      const sev = MAP_SEVERITIES.indexOf((t?.severity ?? '') as (typeof MAP_SEVERITIES)[number]);
      return [Math.round((toMs(c.date) - startMs) / DAY), t?.states ?? [], sev < 0 ? 4 : sev, t ? SECTORS.indexOf(t.sector) : -1, c.topic === 'ai-agent-security' ? 1 : 0, c.title, c.id];
    });
  const count = (f: (e: MapEvent) => boolean) => events.filter(f).length;
  const perState: Record<string, number> = {};
  for (const e of events) for (const s of e[1]) perState[s] = (perState[s] || 0) + 1;
  const sectorTotals = SECTORS.map((_, i) => count((e) => e[3] === i));
  const weekly = Array.from({ length: MAP_WEEKS }, () => [0, 0, 0, 0, 0]);
  for (const e of events) weekly[Math.floor(e[0] / 7)][e[2]]++;
  return {
    start, end, startMs, events, perState, weekly, sectorTotals,
    sectorOrder: SECTORS.map((_, i) => i).sort((a, b) => sectorTotals[b] - sectorTotals[a]).slice(0, 7),
    sevTotals: MAP_SEVERITIES.map((_, i) => count((e) => e[2] === i)),
    earlier: reviewed.length - events.length,
    totals: {
      critical: count((e) => e[2] === 0),
      states: Object.keys(perState).length,
      health: count((e) => e[3] === SECTORS.indexOf('Healthcare')),
      ai: count((e) => e[4] === 1),
      nostate: count((e) => !e[1].length),
    },
  };
}

let cached: ReturnType<typeof build> | undefined;
export const getIncidentMapData = () => (cached ??= build());
