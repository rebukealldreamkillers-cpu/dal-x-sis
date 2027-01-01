// Post-ready PNGs for X and Reddit, rendered at build time from hand-built SVG.
// resvg draws text with the bundled Barlow files, so output does not depend on the build machine's fonts.
import { Resvg } from '@resvg/resvg-js';
import path from 'node:path';
import reviewed from './reviewedCards.js';
import { getIncidentTags, type Severity } from '../data/incidentTags';
import { BUCKETS, bucket, STATE_NAMES, getStateCounts } from '../data/stateCounts';
import { STATE_SHAPES, CALLOUT_STATES, US_WIDTH, US_HEIGHT } from '../data/usMap';
import { getIncidentMapData, MAP_SEVERITIES } from '../data/incidentMap';

type Incident = (typeof reviewed)[number];

const FONT_DIR = path.join(process.cwd(), 'src/assets/fonts');
const FONT_FILES = ['Barlow-Regular.ttf', 'Barlow-SemiBold.ttf', 'Barlow-Bold.ttf'].map((f) => path.join(FONT_DIR, f));

const C = { bg: '#0f0d0c', panel: '#1c1917', line: '#3a2e27', ink: '#f4f0ec', muted: '#cdc2b9', accent: '#ef995f' };
const SEVERITY_COLOR: Record<Severity, string> = { Critical: '#ff8a80', High: '#ffb74d', Medium: '#e6d38a', Low: '#b7b0aa' };
const SEVERITY_RANK: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const SITE = 'dal-x.com/cybersecurity';

export function renderPng(svg: string): Buffer {
  return new Resvg(svg, {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Barlow' },
  }).render().asPng();
}

export const pngResponse = (png: Buffer) =>
  new Response(png, { headers: { 'Content-Type': 'image/png' } });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Greedy word wrap by character budget. When text is cut, the last line ends on a whole word plus an ellipsis.
const DANGLING = /^(a|an|the|of|and|or|to|in|on|at|for|by|with|its|as)$/i;
function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '', i = 0;
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (next.length <= maxChars) { line = next; continue; }
    if (line) { lines.push(line); line = ''; if (lines.length === maxLines) break; }
    line = words[i].length > maxChars ? `${words[i].slice(0, maxChars - 1)}…` : words[i];
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (i < words.length && lines.length) {
    const last = lines[lines.length - 1].split(' ');
    while (last.length > 1 && (last.join(' ').length + 1 > maxChars || DANGLING.test(last[last.length - 1]))) last.pop();
    lines[lines.length - 1] = `${last.join(' ').replace(/[\s,.;:·]+$/, '')}…`;
  }
  return lines;
}

const textLines = (lines: string[], x: number, y: number, lh: number, attrs: string) =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * lh}" ${attrs}>${esc(l)}</text>`).join('');

function frame(w: number, h: number, body: string, kicker: string, site = SITE) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Barlow">
<rect width="${w}" height="${h}" fill="${C.bg}"/>
<rect x="0" y="0" width="${w}" height="8" fill="${C.accent}"/>
<text x="64" y="84" font-size="24" font-weight="600" letter-spacing="3" fill="${C.accent}">${esc(kicker.toUpperCase())}</text>
<text x="${w - 64}" y="84" text-anchor="end" font-size="30" font-weight="700" fill="${C.ink}">DAL-X</text>
${body}
<line x1="64" y1="${h - 96}" x2="${w - 64}" y2="${h - 96}" stroke="${C.line}" stroke-width="2"/>
<text x="64" y="${h - 50}" font-size="24" fill="${C.muted}">Jochanni Labs</text>
<text x="${w - 64}" y="${h - 50}" text-anchor="end" font-size="26" font-weight="600" fill="${C.accent}">${site}</text>
</svg>`;
}

function pill(x: number, y: number, label: string, color: string, fill = 'none') {
  const w = Math.round(label.length * 12.5 + 36);
  return { w, svg: `<rect x="${x}" y="${y}" width="${w}" height="44" rx="22" fill="${fill}" stroke="${color}" stroke-width="2"/><text x="${x + w / 2}" y="${y + 30}" text-anchor="middle" font-size="22" font-weight="600" fill="${color}">${esc(label)}</text>` };
}

// ── Incident card, 1200 × 675 ──────────────────────────────────────
export function incidentSvg(c: Incident): string {
  const tags = getIncidentTags(c.id);
  let x = 64, pills = '';
  if (tags?.severity) { const p = pill(x, 120, `Severity: ${tags.severity}`, SEVERITY_COLOR[tags.severity]); pills += p.svg; x += p.w + 14; }
  if (tags?.sector) { const p = pill(x, 120, tags.sector, C.muted); pills += p.svg; x += p.w + 14; }
  if (tags?.states.length === 1) pills += pill(x, 120, STATE_NAMES[tags.states[0]] ?? tags.states[0], C.muted).svg;

  // Baselines: title from 236 every 64; evidence 56 below the last title line, kept above the date line.
  const title = wrap(c.title, 38, 4);
  const titleY = 236;
  const evidenceY = titleY + (title.length - 1) * 64 + 56;
  const evidenceLines = Math.max(0, Math.min(2, Math.floor((510 - evidenceY) / 38) + 1));
  const evidence = evidenceLines ? wrap(c.evidence.split(' · ').slice(0, 2).join(' · '), 74, evidenceLines) : [];
  const dates = c.lastUpdated !== c.date ? `First disclosed ${fmt(c.date)} · Updated ${fmt(c.lastUpdated)}` : `First disclosed ${fmt(c.date)}`;
  const body = `${pills}
${textLines(title, 64, titleY, 64, `font-size="54" font-weight="700" fill="${C.ink}"`)}
${textLines(evidence, 64, evidenceY, 38, `font-size="28" fill="${C.muted}"`)}
<text x="64" y="${675 - 128}" font-size="24" fill="${C.muted}">${esc(dates)}</text>`;
  return frame(1200, 675, body, 'U.S. Cybersecurity Updates');
}

// ── State map, 1200 × 675 or 1200 × 1200 ───────────────────────────
export function stateMapSvg(square: boolean): string {
  const { counts, ranked, withState, total } = getStateCounts();
  const asOf = fmt(reviewed.reduce((m, c) => (c.lastUpdated > m ? c.lastUpdated : m), ''));
  const w = 1200, h = square ? 1200 : 675;
  // Real state outlines, scaled into the image. Small eastern states go unlabelled here; the top-states list carries the numbers.
  // The Aleutians extend about 58 units left of the atlas origin, so the map starts inset.
  const scale = square ? 1.1 : 0.677, mx = square ? 92 : 64, my = square ? 240 : 128;
  const label = (square ? 16 : 12.5) / scale;
  const map = `<g transform="translate(${mx} ${my}) scale(${scale})">
<g stroke="#6b574b" stroke-width="${0.9 / scale}" stroke-linejoin="round">${STATE_SHAPES.map((st) => `<path d="${st.d}" fill="${bucket(counts[st.code]).fill}"/>`).join('')}</g>
<g text-anchor="middle" font-weight="700">${STATE_SHAPES.filter((st) => !CALLOUT_STATES.includes(st.code)).map((st) => {
    const n = counts[st.code], ink = bucket(n).ink;
    return n
      ? `<text x="${st.cx}" y="${st.cy - label * 0.15}" font-size="${label}" fill="${ink}">${st.code}</text><text x="${st.cx}" y="${st.cy + label * 0.95}" font-size="${label * 0.92}" font-weight="600" fill="${ink}">${n}</text>`
      : `<text x="${st.cx}" y="${st.cy + label * 0.35}" font-size="${label}" fill="${ink}">${st.code}</text>`;
  }).join('')}</g>
</g>`;
  const legend = (lx: number, ly: number) => BUCKETS.map((b, i) => {
    const ox = lx + i * 190;
    return `<rect x="${ox}" y="${ly}" width="26" height="26" rx="5" fill="${b.fill}" stroke="#493a32"/><text x="${ox + 38}" y="${ly + 21}" font-size="22" fill="${C.muted}">${b.label}</text>`;
  }).join('');
  const top = ranked.slice(0, 5);
  const topList = (tx: number, ty: number) => top.map(([code, n], i) =>
    `<text x="${tx}" y="${ty + i * 42}" font-size="28" fill="${C.ink}">${esc(STATE_NAMES[code])}</text><text x="${tx + 330}" y="${ty + i * 42}" text-anchor="end" font-size="28" font-weight="700" fill="${C.accent}">${n}</text>`).join('');
  const note = `${withState} of ${total} reviewed cases have a state`;
  let body: string;
  if (square) {
    body = `<text x="64" y="150" font-size="56" font-weight="700" fill="${C.ink}">Reviewed U.S. cyber cases by state</text>
<text x="64" y="200" font-size="26" fill="${C.muted}">As of ${esc(asOf)} · ${esc(note)}</text>
${map}${legend(64, my + US_HEIGHT * scale + 28)}`;
  } else {
    // Landscape: map on the left, title, top states and a two-row legend on the right.
    const rx = mx + US_WIDTH * scale + 40;
    const compactLegend = BUCKETS.map((b, i) => {
      const ox = rx + (i % 3) * 120, oy = 530 + Math.floor(i / 3) * 34;
      return `<rect x="${ox}" y="${oy - 20}" width="22" height="22" rx="4" fill="${b.fill}" stroke="#493a32"/><text x="${ox + 30}" y="${oy - 2}" font-size="18" fill="${C.muted}">${b.label}</text>`;
    }).join('');
    body = `${map}
<text x="${rx}" y="170" font-size="40" font-weight="700" fill="${C.ink}">Reviewed cases</text>
<text x="${rx}" y="216" font-size="40" font-weight="700" fill="${C.ink}">by state</text>
<text x="${rx}" y="256" font-size="22" fill="${C.muted}">As of ${esc(asOf)}</text>
${topList(rx, 310)}
${compactLegend}`;
  }
  return frame(w, h, body, 'U.S. Cybersecurity Updates');
}

// ── Weekly summary, 1200 × 675 or 1200 × 1200 ──────────────────────
// Weeks end on today's date in Eastern time, matching the reporting dates used across the site.
export function weeklyStats(end = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) {
  const start = new Date(Date.parse(`${end}T12:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
  const inWeek = (d: string) => d >= start && d <= end;
  // New means first publicly reported this week (c.date), the same rule as the activity log and the incident map.
  const added = reviewed.filter((c) => inWeek(c.date));
  const updated = reviewed.filter((c) => !inWeek(c.date) && c.timeline.some((t) => t.date > c.date && inWeek(t.date)));
  const sev = (c: Incident) => getIncidentTags(c.id)?.severity;
  const ranked = [...added].sort((a, b) => (SEVERITY_RANK[sev(a) ?? 'Low'] + (sev(a) ? 0 : 4)) - (SEVERITY_RANK[sev(b) ?? 'Low'] + (sev(b) ? 0 : 4)) || b.date.localeCompare(a.date));
  return { start, end, added: added.length, updated: updated.length, critical: added.filter((c) => sev(c) === 'Critical').length, top: ranked };
}

export function weeklySvg(square: boolean): string {
  const s = weeklyStats();
  const w = 1200, h = square ? 1200 : 675;
  const range = `${fmt(s.start).replace(/, \d{4}$/, '')} to ${fmt(s.end)}`;
  const stats = [['New cases', s.added], ['Updates', s.updated], ['New critical', s.critical]] as const;
  const sy = square ? 300 : 236, bw = 340, bh = square ? 170 : 132;
  const blocks = stats.map(([label, n], i) => {
    const bx = 64 + i * (bw + 30);
    return `<rect x="${bx}" y="${sy}" width="${bw}" height="${bh}" rx="12" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
<text x="${bx + 28}" y="${sy + (square ? 96 : 74)}" font-size="${square ? 76 : 60}" font-weight="700" fill="${i === 2 ? SEVERITY_COLOR.Critical : C.accent}">${n}</text>
<text x="${bx + 28}" y="${sy + bh - 28}" font-size="26" fill="${C.muted}">${label}</text>`;
  }).join('');
  const listY = sy + bh + (square ? 90 : 50);
  const count = square ? 6 : 3, lh = square ? 70 : 44;
  const items = s.top.slice(0, count).map((c, i) => {
    const sv = getIncidentTags(c.id)?.severity;
    const y = listY + (square ? 56 : 34) + i * lh;
    const dot = sv ? `<circle cx="78" cy="${y - 9}" r="8" fill="${SEVERITY_COLOR[sv]}"/>` : '';
    return `${dot}<text x="100" y="${y}" font-size="${square ? 30 : 26}" fill="${C.ink}">${esc(wrap(c.title, square ? 62 : 70, 1)[0])}</text>`;
  }).join('');
  const body = `<text x="64" y="${square ? 160 : 150}" font-size="${square ? 60 : 50}" font-weight="700" fill="${C.ink}">This week in U.S. cyber incidents</text>
<text x="64" y="${square ? 214 : 194}" font-size="26" fill="${C.muted}">${esc(range)} · reviewed cases</text>
${blocks}
${s.top.length ? `<text x="64" y="${listY}" font-size="22" font-weight="600" letter-spacing="2" fill="${C.accent}">MOST SEVERE NEW CASES</text>${items}` : ''}`;
  return frame(w, h, body, 'Weekly summary');
}

// ── Cyber incident map, 1200 × 675 or 1200 × 1200 ──────────────────
// A still of the animated map's final frame: state heat and one circle per state, colored like the page.
const MAP_SEV_COLOR = ['#ff4d2e', '#f08a4b', '#d8b88a', '#7f909c', '#6a5a50'];
function mixHex(a: string, b: string, p: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) * p + ch(b, i) * (1 - p)).toString(16).padStart(2, '0')).join('')}`;
}

export function incidentMapSvg(square: boolean): string {
  const d = getIncidentMapData();
  const w = 1200, h = square ? 1200 : 675;
  const range = `${fmt(d.start).replace(/, \d{4}$/, '')} to ${fmt(d.end)}`;
  const top = Math.max(1, ...Object.values(d.perState));
  // The Aleutians extend about 58 units left of the atlas origin, so the map starts inset.
  const scale = square ? 1 : 0.62, mx = 64 + 58 * scale, my = square ? 380 : 130;
  const map = `<g transform="translate(${mx} ${my}) scale(${scale})">
<g stroke="#4a3b32" stroke-width="${0.9 / scale}" stroke-linejoin="round">${STATE_SHAPES.map((st) => {
    const n = d.perState[st.code] || 0;
    return `<path d="${st.d}" fill="${n ? mixHex('#e86020', '#1f1a17', 0.12 + 0.48 * Math.sqrt(n / top)) : '#1f1a17'}"/>`;
  }).join('')}</g>
<g fill="#ff8c50" fill-opacity="0.28" stroke="#ff9a5c" stroke-width="${1.4 / scale}">${STATE_SHAPES.filter((st) => d.perState[st.code]).map((st) =>
    `<circle cx="${st.cx}" cy="${st.cy}" r="${(3 + 2.4 * Math.sqrt(d.perState[st.code])).toFixed(1)}"/>`).join('')}</g>
</g>`;
  const stats: [string, number, string][] = [
    ['Critical', d.totals.critical, MAP_SEV_COLOR[0]],
    ['States and DC', d.totals.states, C.ink],
    ['Healthcare', d.totals.health, C.ink],
    ['AI agent security', d.totals.ai, C.ink],
  ];
  const legend = (lx: number, ly: number, gap: number) => MAP_SEVERITIES.map((s, i) =>
    `<circle cx="${lx + i * gap + 9}" cy="${ly - 7}" r="9" fill="${MAP_SEV_COLOR[i]}"/><text x="${lx + i * gap + 26}" y="${ly}" font-size="20" fill="${C.muted}">${s} ${d.sevTotals[i]}</text>`).join('');

  let body: string;
  if (square) {
    const bw = (w - 128 - 3 * 20) / 4;
    const blocks = stats.map(([label, n, color], i) => {
      const bx = 64 + i * (bw + 20);
      return `<rect x="${bx}" y="236" width="${bw}" height="112" rx="12" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
<text x="${bx + 24}" y="300" font-size="52" font-weight="700" fill="${color}">${n}</text>
<text x="${bx + 24}" y="332" font-size="21" fill="${C.muted}">${esc(label)}</text>`;
    }).join('');
    body = `<text x="64" y="150" font-size="54" font-weight="700" fill="${C.ink}">${d.events.length} reviewed U.S. cyber incidents</text>
<text x="64" y="198" font-size="26" fill="${C.muted}">${esc(range)} · by state, severity and sector</text>
${blocks}${map}${legend(64, 1050, 190)}`;
  } else {
    const rx = 760, cw = w - 64 - rx, bw = (cw - 16) / 2;
    const blocks = stats.map(([label, n, color], i) => {
      const bx = rx + (i % 2) * (bw + 16), by = 262 + Math.floor(i / 2) * 94;
      return `<rect x="${bx}" y="${by}" width="${bw}" height="80" rx="10" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
<text x="${bx + 18}" y="${by + 44}" font-size="38" font-weight="700" fill="${color}">${n}</text>
<text x="${bx + 18}" y="${by + 68}" font-size="17" fill="${C.muted}">${esc(label)}</text>`;
    }).join('');
    // Weekly stacked bars by severity, the same curve as the page's timeline.
    const wmax = Math.max(1, ...d.weekly.map((wk) => wk.reduce((a, b) => a + b, 0)));
    const slot = cw / d.weekly.length;
    const bars = d.weekly.map((wk, i) => {
      let y = 548;
      return wk.map((n, s) => { const bh = (n / wmax) * 58; y -= bh; return bh ? `<rect x="${(rx + i * slot + 2).toFixed(1)}" y="${y.toFixed(1)}" width="${(slot - 4).toFixed(1)}" height="${bh.toFixed(1)}" fill="${MAP_SEV_COLOR[s]}"/>` : ''; }).join('');
    }).join('');
    body = `${map}
<text x="${rx}" y="160" font-size="42" font-weight="700" fill="${C.ink}">${d.events.length} reviewed</text>
<text x="${rx}" y="208" font-size="42" font-weight="700" fill="${C.ink}">cyber incidents</text>
<text x="${rx}" y="242" font-size="21" fill="${C.muted}">${esc(range)}</text>
${blocks}
<text x="${rx}" y="476" font-size="15" font-weight="600" letter-spacing="2" fill="${C.accent}">WEEKLY REVIEWED CASES</text>
${bars}
${legend(64, 548, 150)}`;
  }
  return frame(w, h, body, 'U.S. Cyber Incident Map', 'dal-x.com/cyber-incident-map');
}