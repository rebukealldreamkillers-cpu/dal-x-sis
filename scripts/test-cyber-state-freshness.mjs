import assert from 'node:assert/strict';
import { test } from 'node:test';
import { automaticState, manualReviewDue } from '../src/components/cyber-state-freshness.js';
const now = Date.parse('2026-12-01T15:12Z');
const stamp = '2026-12-01T15:06:00Z';
const source = { checkedAt: stamp, status: 'current', latestReportAt: '2026-11-30' };
test('live verified date and successful check replace an older snapshot', () => {
  assert.deepEqual(automaticState('2026-11-20', source, stamp, false, now), { newest: '2026-11-30', checkedAt: stamp, status: 'Current' });
});
test('failures keep verified dates without saying they are current', () => {
  assert.equal(automaticState('2026-11-20', source, stamp, true, now).status, 'Check delayed');
  assert.equal(automaticState('2026-11-20', {...source, status: 'delayed'}, stamp, false, now).status, 'Check delayed');
  assert.equal(automaticState('2026-11-20', {...source, checkedAt: '2026-11-30'}, stamp, false, now).status, 'Check delayed');
  assert.equal(automaticState('2026-11-20', null, null, false, now).status, 'Awaiting live check');
  assert.equal(automaticState('2026-12-01', source, stamp, false, now).newest, '2026-12-01');
});
test('manual review comes due after seven days', () => {
  assert.equal(manualReviewDue('2026-11-21', now), true);
  assert.equal(manualReviewDue('2026-11-28', now), false);
});
