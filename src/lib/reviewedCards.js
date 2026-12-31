// Reviewed cards with each timeline in date order. Pages treat the last entry as the
// latest update, so late backfills must not sit at the end. Same-day order is kept.
import data from '../data/reviewedIncidents.json';

export default data.map((c) => ({
  ...c,
  timeline: [...c.timeline].sort((a, b) => a.date.localeCompare(b.date)),
}));
