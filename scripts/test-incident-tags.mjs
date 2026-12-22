// Checks src/data/incidentTags.json: every key is a reviewed incident and every value is valid.
// Untagged incidents are reported, not failed, because new cards publish without tags.
import { readFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const reviewed = read('../src/data/reviewedIncidents.json');
const tags = read('../src/data/incidentTags.json');
const SECTORS = new Set(['Healthcare', 'Financial services', 'Insurance', 'Government', 'Education', 'Retail and hospitality', 'Technology', 'Manufacturing', 'Energy and utilities', 'Legal and professional services', 'Transportation and logistics', 'Other']);
const STATES = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const DATA = new Set(['yes', 'no-evidence', 'unknown']);
const SEVERITY = new Set(['Critical', 'High', 'Medium', 'Low']);

const ids = new Set(reviewed.map((c) => c.id));
const errors = [];
for (const [id, t] of Object.entries(tags)) {
  if (!ids.has(id)) errors.push(`${id}: not a reviewed incident`);
  if (!Array.isArray(t.states) || t.states.some((s) => !STATES.has(s))) errors.push(`${id}: bad states ${JSON.stringify(t.states)}`);
  if (!SECTORS.has(t.sector)) errors.push(`${id}: bad sector ${t.sector}`);
  if (!DATA.has(t.customerData)) errors.push(`${id}: bad customerData ${t.customerData}`);
  if (t.severity !== undefined && !SEVERITY.has(t.severity)) errors.push(`${id}: bad severity ${t.severity}`);
}
const untagged = reviewed.filter((c) => !tags[c.id]).map((c) => c.id);
if (untagged.length) console.log(`${untagged.length} untagged incident(s):\n  ${untagged.join('\n  ')}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`incident tags OK: ${Object.keys(tags).length} tagged`);

// Related case groups must reference reviewed incidents and have at least two members.
const related = read('../src/data/relatedCases.json');
const groupErrors = related.flatMap((g) => [
  ...(g.ids.length < 2 ? [`${g.name}: fewer than two cases`] : []),
  ...g.ids.filter((id) => !ids.has(id)).map((id) => `${g.name}: ${id} is not a reviewed incident`),
]);
if (groupErrors.length) { console.error(groupErrors.join('\n')); process.exit(1); }
console.log(`related groups OK: ${related.length}`);
