// Builds the subscriber email for the latest Decision Governance Weekly issue, plus the reviewed
// U.S. cyber cases updated around it. Runs at build time only. The Apps Script mailer in
// scripts/weekly-mailer fetches the result from /weekly/email.json and sends it to the signup list.
import reviewed from '../data/reviewedIncidents.json';

const SITE = 'https://www.dal-x.com';
const UNSUBSCRIBE = '{{UNSUBSCRIBE_URL}}';
const CASE_LIMIT = 5;

const issueSources = import.meta.glob('../pages/weekly/*/index.astro', { query: '?raw', import: 'default', eager: true });

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const text = (html) => decode(html.replace(/<sup>.*?<\/sup>/gs, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function excerpt(s, max = 300) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = cut.lastIndexOf('. ');
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

function longDate(iso) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function parseIssue(slug, src) {
  const base = src.match(/<Base\s+title="([^"]*)"\s+description="([^"]*)"/);
  const title = base ? decode(base[1]) : 'Decision Governance Weekly';
  const issueNumber = Number(title.match(/Issue\s+(\d+)/i)?.[1]) || null;
  const period = src.match(/Reporting period<\/span><span class="weekly-meta-value">([^<]*)</)?.[1];
  const sections = [...src.matchAll(/<section class="weekly-section[^"]*">(.*?)<\/section>/gs)].map(([, body]) => {
    const firstP = [...body.matchAll(/<p(?: class="([^"]*)")?>(.*?)<\/p>/gs)].find(([, cls]) => !cls || cls === 'weekly-lead-p');
    return {
      label: text(body.match(/<div class="weekly-secnum">(.*?)<\/div>/s)?.[1] ?? ''),
      heading: text(body.match(/<h2>(.*?)<\/h2>/s)?.[1] ?? ''),
      summary: firstP ? excerpt(text(firstP[2])) : '',
    };
  }).filter((s) => s.heading);
  return {
    slug,
    date: slug,
    url: `${SITE}/weekly/${slug}/`,
    issueNumber,
    period: period ? decode(period) : null,
    description: base ? decode(base[2]) : '',
    sections,
  };
}

export function latestIssue() {
  const [path, src] = Object.entries(issueSources)
    .filter(([p]) => /\/weekly\/\d{4}-\d{2}-\d{2}\/index\.astro$/.test(p))
    .sort(([a], [b]) => b.localeCompare(a))[0];
  return parseIssue(path.match(/(\d{4}-\d{2}-\d{2})/)[1], src);
}

// Cases opened or updated in the seven days before the issue, newest first.
function recentCases(issueDate) {
  const from = new Date(`${issueDate}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 7);
  const since = from.toISOString().slice(0, 10);
  return [...reviewed]
    .filter((c) => c.lastUpdated >= since)
    .sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated) || b.date.localeCompare(a.date))
    .slice(0, CASE_LIMIT)
    .map((c) => ({
      title: c.title,
      evidence: c.evidence,
      updated: c.lastUpdated !== c.date,
      date: c.lastUpdated,
      url: `${SITE}/cybersecurity/incidents/${c.id}/`,
      topic: c.topic === 'ai-agent-security' ? 'AI agent security' : 'U.S. cyber incident',
    }));
}

const C = { page: '#efe9e4', card: '#ffffff', ink: '#1d1612', body: '#3b302a', muted: '#7a6a5f', line: '#e7ddd5', dark: '#1a1411', accent: '#e27539', accentSoft: '#f6ac80', link: '#b4511b' };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

function renderHtml(issue, cases, subject, preheader) {
  const [lead, ...rest] = issue.sections;
  const eyebrow = (s, color = C.accent) => `<div style="font:700 11px/1.4 ${MONO};letter-spacing:1.5px;text-transform:uppercase;color:${color};margin:0 0 8px">${esc(s)}</div>`;
  const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:6px;background:${C.accent}"><a href="${href}" style="display:inline-block;padding:13px 22px;font:700 15px/1 ${FONT};color:#1a120d;text-decoration:none;border-radius:6px">${esc(label)}</a></td></tr></table>`;

  const sectionRows = rest.map((s) => `
          <tr><td style="padding:22px 32px 0">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
              <td width="3" style="background:${C.accentSoft};border-radius:2px"></td>
              <td style="padding:2px 0 2px 16px">
                ${eyebrow(s.label, C.muted)}
                <div style="font:700 18px/1.35 ${FONT};color:${C.ink};margin:0 0 6px">${esc(s.heading)}</div>
                ${s.summary ? `<div style="font:400 15px/1.6 ${FONT};color:${C.body}">${esc(s.summary)}</div>` : ''}
              </td>
            </tr></table>
          </td></tr>`).join('');

  const caseRows = cases.map((c) => `
                <tr><td style="padding:14px 0;border-top:1px solid #3a2c24">
                  <div style="font:700 10px/1.4 ${MONO};letter-spacing:1.3px;text-transform:uppercase;color:${C.accentSoft};margin:0 0 5px">${esc(c.updated ? `Update · ${c.topic}` : c.topic)} · ${esc(longDate(c.date))}</div>
                  <a href="${c.url}" style="font:700 16px/1.4 ${FONT};color:#ffffff;text-decoration:none">${esc(c.title)}</a>
                  <div style="font:400 13px/1.5 ${FONT};color:#c9b9ae;margin-top:4px">${esc(c.evidence)}</div>
                </td></tr>`).join('');

  const cyberBlock = cases.length ? `
          <tr><td style="padding:32px 32px 0">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.dark};border-radius:10px"><tr><td style="padding:24px 24px 10px">
              ${eyebrow('U.S. Cybersecurity Updates', C.accentSoft)}
              <div style="font:700 20px/1.3 ${FONT};color:#ffffff;margin:0 0 10px">Reviewed cases from the past week</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${caseRows}
              </table>
              <div style="padding:6px 0 14px"><a href="${SITE}/cybersecurity/" style="font:700 14px/1.4 ${FONT};color:${C.accentSoft}">See every reviewed case →</a></div>
            </td></tr></table>
          </td></tr>` : '';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;background:${C.card};border-radius:12px;overflow:hidden">
      <tr><td style="background:${C.dark};padding:28px 32px 30px;border-bottom:4px solid ${C.accent}">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="padding-right:12px"><img src="${SITE}/weekly/jochanni-labs-logo.jpg" width="44" height="44" alt="Jochanni Labs" style="display:block;border-radius:8px"></td>
          <td style="font:700 11px/1.4 ${MONO};letter-spacing:1.5px;text-transform:uppercase;color:${C.accentSoft}">Jochanni Labs${issue.issueNumber ? ` · Issue ${issue.issueNumber}` : ''}</td>
        </tr></table>
        <div style="font:800 30px/1.15 ${FONT};color:#ffffff;margin:20px 0 8px;letter-spacing:-0.5px">Decision Governance Weekly</div>
        <div style="font:400 15px/1.5 ${FONT};color:#e9ded6">What happened. Where enforcement failed. How DAL-X can enforce authority before execution.</div>
        <div style="font:400 13px/1.5 ${FONT};color:#c2b2a7;margin-top:14px">${esc(issue.period ?? longDate(issue.date))}</div>
      </td></tr>
      ${lead ? `
      <tr><td style="padding:30px 32px 6px">
        ${eyebrow(lead.label || 'Opening finding')}
        <div style="font:800 24px/1.25 ${FONT};color:${C.ink};margin:0 0 12px;letter-spacing:-0.3px"><a href="${issue.url}" style="color:${C.ink};text-decoration:none">${esc(lead.heading)}</a></div>
        <div style="font:400 16px/1.65 ${FONT};color:${C.body};margin:0 0 20px">${esc(lead.summary || issue.description)}</div>
        ${button(issue.url, 'Read the full issue')}
      </td></tr>` : `
      <tr><td style="padding:30px 32px 6px">
        <div style="font:400 16px/1.65 ${FONT};color:${C.body};margin:0 0 20px">${esc(issue.description)}</div>
        ${button(issue.url, 'Read the full issue')}
      </td></tr>`}
      ${rest.length ? `<tr><td style="padding:28px 32px 0"><div style="border-top:1px solid ${C.line};font-size:0;line-height:0">&nbsp;</div></td></tr>
          <tr><td style="padding:22px 32px 0">${eyebrow('Inside this issue')}</td></tr>${sectionRows}` : ''}
      ${cyberBlock}
      <tr><td align="center" style="padding:30px 32px 8px">
        <div style="font:700 12px/1.4 ${MONO};letter-spacing:2px;text-transform:uppercase;color:${C.accent};margin-bottom:16px">No Authority. No Execution.</div>
        ${`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>${button(issue.url, 'Read Issue' + (issue.issueNumber ? ` ${issue.issueNumber}` : '') + ' on DAL-X')}</td></tr></table>`}
      </td></tr>
      <tr><td style="padding:26px 32px 30px;border-top:1px solid ${C.line}">
        <div style="font:400 13px/1.6 ${FONT};color:${C.muted}">
          Published by Jochanni Labs. Founder and publisher Kevin Moore. Public sources only. Each issue links its sources in full on <a href="${SITE}/weekly/" style="color:${C.link}">dal-x.com/weekly</a>.<br><br>
          You are receiving this because you signed up for the free weekly brief on dal-x.com. Reply to this email to reach Kevin directly.<br>
          <a href="${UNSUBSCRIBE}" style="color:${C.link}">Unsubscribe</a> · <a href="${SITE}/weekly/" style="color:${C.link}">All issues</a> · <a href="${SITE}/cybersecurity/" style="color:${C.link}">U.S. Cybersecurity Updates</a>
        </div>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

function renderText(issue, cases) {
  const lines = [`DECISION GOVERNANCE WEEKLY${issue.issueNumber ? ` · ISSUE ${issue.issueNumber}` : ''}`, issue.period ?? longDate(issue.date), ''];
  for (const s of issue.sections) lines.push(s.label.toUpperCase(), s.heading, ...(s.summary ? [s.summary] : []), '');
  lines.push(`Read the full issue: ${issue.url}`, '');
  if (cases.length) {
    lines.push('U.S. CYBERSECURITY UPDATES: REVIEWED CASES FROM THE PAST WEEK', '');
    for (const c of cases) lines.push(c.title, c.url, '');
  }
  lines.push('No Authority. No Execution.', '', `Unsubscribe: ${UNSUBSCRIBE}`);
  return lines.join('\n');
}

export function buildWeeklyEmail() {
  const issue = latestIssue();
  const cases = recentCases(issue.date);
  const lead = issue.sections[0]?.heading;
  const subject = `Decision Governance Weekly${issue.issueNumber ? `, Issue ${issue.issueNumber}` : ''}${lead ? `: ${lead}` : ''}`;
  const preheader = issue.description || lead || 'This week in decision governance and U.S. cybersecurity.';
  return {
    id: `weekly-${issue.date}`,
    issueNumber: issue.issueNumber,
    date: issue.date,
    url: issue.url,
    subject,
    preheader,
    unsubscribePlaceholder: UNSUBSCRIBE,
    html: renderHtml(issue, cases, subject, preheader),
    text: renderText(issue, cases),
  };
}
