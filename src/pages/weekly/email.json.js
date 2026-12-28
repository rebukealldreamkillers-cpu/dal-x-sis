// Subscriber email for the latest issue. Fetched by the Apps Script mailer (scripts/weekly-mailer).
import { buildWeeklyEmail } from '../../lib/weeklyEmail';

export function GET() {
  return new Response(JSON.stringify(buildWeeklyEmail()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
