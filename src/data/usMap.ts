// U.S. state outlines for build-time maps. us-atlas ships Census boundaries already projected
// (Albers USA, 975 × 610) with Alaska and Hawaii as insets, so paths need no projection library.
// The Aleutians reach x ≈ -58, so drawings leave room left of the origin.
import { feature } from 'topojson-client';
import topology from 'us-atlas/states-albers-10m.json';
import { STATE_NAMES } from './stateCounts';

type Ring = [number, number][];
const CODE_BY_NAME = Object.fromEntries(Object.entries(STATE_NAMES).map(([code, name]) => [name, code]));

// Area-weighted centroid of a ring, used to place labels inside the largest piece of each state.
function ringCentroid(ring: Ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
  }
  return { area: Math.abs(a / 2), x: x / (3 * a), y: y / (3 * a) };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const ringPath = (ring: Ring) => `M${ring.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L')}Z`;

export interface StateShape { code: string; d: string; cx: number; cy: number }

export const US_WIDTH = 975, US_HEIGHT = 610;

// Hand-tuned label points where the centroid sits badly (Florida's peninsula, Louisiana's coast, Michigan's lower peninsula).
const LABEL_NUDGE: Record<string, [number, number]> = { FL: [18, 10], LA: [-10, -6], MI: [10, 18], ID: [0, 20], KY: [8, 2], CA: [-8, 8] };

export const STATE_SHAPES: StateShape[] = (feature(topology as any, (topology as any).objects.states) as any).features
  .map((f: any) => {
    const code = CODE_BY_NAME[f.properties.name];
    const polys: Ring[][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const outer = polys.map((p) => ringCentroid(p[0])).sort((a, b) => b.area - a.area)[0];
    const [nx, ny] = LABEL_NUDGE[code] ?? [0, 0];
    return { code, d: polys.map((p) => p.map(ringPath).join('')).join(''), cx: r1(outer.x + nx), cy: r1(outer.y + ny) };
  })
  .filter((s: StateShape) => s.code);

// Small eastern states are labelled in a column to the right with leader lines.
export const CALLOUT_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
