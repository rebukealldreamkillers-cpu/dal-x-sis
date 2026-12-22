// RSS feed of reviewed U.S. cyber cases, newest development first. Each material update gets its
// own item (guid includes lastUpdated), so subscribers see when a case develops.
import reviewed from '../../data/reviewedIncidents.json';
import { getIncidentTags } from '../../data/incidentTags';

const LIMIT = 50;

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

const rfc822 = (d) => new Date(`${d}T12:00:00Z`).toUTCString();

export function GET({ site }) {
  const base = site ?? new URL('https://www.dal-x.com');
  const page = new URL('/cybersecurity/', base).href;
  const self = new URL('/cybersecurity/reviewed.xml', base).href;
  const cases = [...reviewed]
    .sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated) || b.date.localeCompare(a.date))
    .slice(0, LIMIT);

  const items = cases.map((c) => {
    const link = new URL(`/cybersecurity/incidents/${c.id}/`, base).href;
    const tags = getIncidentTags(c.id);
    const updated = c.lastUpdated !== c.date;
    const latest = c.timeline[c.timeline.length - 1];
    const description = [
      updated ? `Latest (${latest.date}): ${latest.kind}. ${latest.fact}` : null,
      `What happened: ${c.happened}`,
      `What was affected: ${c.affected}`,
      `Who confirmed it: ${c.confirmed}`,
      `What is still unknown: ${c.unknown}`,
      `Sources: ${c.sources.map((s) => `${s.label} (${s.url})`).join('; ')}`,
    ].filter(Boolean).join('\n\n');
    const categories = [tags?.severity && `Severity: ${tags.severity}`, tags?.sector, c.topic === 'ai-agent-security' ? 'AI agent security' : 'National cyber incident']
      .filter(Boolean).map((cat) => `<category>${escapeXml(cat)}</category>`).join('');
    return `<item>
      <title>${escapeXml(updated ? `Update: ${c.title}` : c.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(`${c.id}@${c.lastUpdated}`)}</guid>
      <pubDate>${rfc822(c.lastUpdated)}</pubDate>
      ${categories}
      <description>${escapeXml(description)}</description>
    </item>`;
  });

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
  <title>DAL-X | Reviewed U.S. cybersecurity incidents</title>
  <link>${escapeXml(page)}</link>
  <atom:link href="${escapeXml(self)}" rel="self" type="application/rss+xml"/>
  <description>Reviewed U.S. cyber incidents and AI agent security cases from Jochanni Labs, with sources, what is confirmed and what is still unknown.</description>
  <language>en-us</language>
  <lastBuildDate>${rfc822(cases[0]?.lastUpdated ?? new Date().toISOString().slice(0, 10))}</lastBuildDate>
  ${items.join('\n')}
</channel></rss>`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
