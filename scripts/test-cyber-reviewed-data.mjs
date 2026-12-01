import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { withReviewedCases } from '../src/components/cyber-reviewed-data.js';
import { mergeReporting } from '../src/components/cyber-reporting-data.js';
import { buildNumbers } from '../src/components/cyber-numbers-data.js';

const load = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url)));
const totals = (view, feed) => buildNumbers(mergeReporting(view,feed)).windows[90].series;

test('canonical reviewed cases replace the stale archive copies without affecting public totals', () => {
  const archive = load('public/cybersecurity-data/archive-snapshot.json');
  const cards = load('src/data/reviewedIncidents.json');
  const feed = {generatedAt:'2026-12-01T15:00:00Z', publicRecords:[]};
  const canonical = totals(withReviewedCases(archive,cards),feed);
  const previous = totals(archive,feed);
  assert.equal(canonical.reviewed.total,35);
  assert.equal(canonical.agent.total,12);
  assert.equal(canonical.public.total,previous.public.total);
});

test('a newly published reviewed case appears with a delayed public feed and a timeline update does not move the original disclosure date', () => {
  const archive = {generatedAt:'2026-11-21',items:[]};
  const card = {id:'case', title:'Example case', date:'2026-11-27', lastUpdated:'2026-11-29', sources:[{url:'https://example.com/report'}]};
  const view=withReviewedCases(archive,[card]);
  const merged=mergeReporting(view,{generatedAt:'2026-11-22',publicRecords:[]});
  assert.equal(merged.generatedAt,'2026-11-29');
  assert.equal(merged.items.length,1);
  assert.equal(merged.items[0].date,'2026-11-27');
});
