// Checks src/data/authorityLens.json: keys are reviewed incidents, controls are known, and the
// text follows the publication's prose rules (no em dashes, no sentence opening with And/Or/But/That).
import { readFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const reviewed = new Set(read('../src/data/reviewedIncidents.json').map((c) => c.id));
const lens = read('../src/data/authorityLens.json');
const CONTROLS = new Set(['trigger-logic', 'authority-routing', 'execution-gating', 'decision-recording', 'audit-evidence']);

const errors = [];
for (const [id, l] of Object.entries(lens)) {
  if (!reviewed.has(id)) errors.push(`${id}: not a reviewed incident`);
  if (!CONTROLS.has(l.control)) errors.push(`${id}: unknown control ${l.control}`);
  if (typeof l.text !== 'string' || !l.text.trim()) errors.push(`${id}: empty text`);
  if (/—/.test(l.text)) errors.push(`${id}: em dash`);
  if (/(^|[.!?]\s+)(And|Or|But|That)\b/.test(l.text)) errors.push(`${id}: sentence starts with And/Or/But/That`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`authority lens OK: ${Object.keys(lens).length} entries`);
