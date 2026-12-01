const maxFeedAge = 2 * 60 * 60_000;
const manualReviewAge = 7 * 24 * 60 * 60_000;
const day = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) ? value.slice(0, 10) : '';

export function automaticState(saved, source, generatedAt, delayed, now = Date.now()) {
  const check = Date.parse(source?.checkedAt);
  const generated = Date.parse(generatedAt);
  const current = !delayed && source?.status === 'current' && Number.isFinite(check) && Number.isFinite(generated)
    && now - check < maxFeedAge && now - generated < maxFeedAge;
  const latest = day(source?.latestReportAt);
  return {
    newest: latest > saved ? latest : saved,
    checkedAt: Number.isFinite(check) ? source.checkedAt : '',
    status: current ? 'Current' : source || delayed ? 'Check delayed' : 'Awaiting live check',
  };
}

export function manualReviewDue(checkedOn, now = Date.now()) {
  return !checkedOn || now - Date.parse(checkedOn) >= manualReviewAge;
}
