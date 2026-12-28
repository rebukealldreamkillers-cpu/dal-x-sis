// Browser preview of the subscriber email for the latest issue.
import { buildWeeklyEmail } from '../../lib/weeklyEmail';

export function GET() {
  const { html } = buildWeeklyEmail();
  return new Response(html.replace('<head>', '<head><meta name="robots" content="noindex">'), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
