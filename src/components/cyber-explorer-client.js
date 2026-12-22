// Explore reviewed cases: shared filters drive the headline numbers, the state map, the
// sector-by-severity table and the case list. Filters live in the URL so any view can be shared.
const root = document.querySelector('[data-cx]');
if (root) init(root);

function init(root) {
  const { cases, states: STATE_NAMES, buckets: BUCKETS, levels: LEVELS, groups: GROUPS } = JSON.parse(root.querySelector('[data-cx-data]').textContent);
  const form = root.querySelector('[data-cx-filters]');
  const FIELDS = ['q', 'state', 'sector', 'severity', 'data', 'type', 'window', 'week', 'group'];
  const LABELS = { state: 'State', sector: 'Sector', severity: 'Severity', data: 'Customer data', type: 'Type', window: 'Updated', q: 'Search', week: 'Week of', group: 'Connection' };
  const DATA_LABELS = { yes: 'Confirmed exposed', 'no-evidence': 'No evidence', unknown: 'Not established' };
  const TYPE_LABELS = { national: 'National cyber incident', ai: 'AI agent security' };
  const SEV_COLOR = { Critical: '#ff8a80', High: '#ffb74d', Medium: '#e6d38a', Low: '#b7b0aa' };
  const PAGE = 25;
  const f = { q: '', state: '', sector: '', severity: '', data: '', type: '', window: '', week: '', group: '', sort: 'updated' };
  let limit = PAGE;

  // ── helpers ──────────────────────────────────────────────────────
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
    return el;
  };
  const fmt = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const daysAgo = (n) => new Date(Date.parse(`${today}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  const bucket = (n) => [...BUCKETS].reverse().find((b) => n >= b.min);
  const caseUrl = (id) => `/cybersecurity/incidents/${id}/`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const sevRank = (s) => (s ? LEVELS.indexOf(s) : 9);
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const groupBySlug = Object.fromEntries((GROUPS ?? []).map((g) => [slug(g.name), g]));
  const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
  // Weeks start Monday; dates are YYYY-MM-DD strings read as UTC noon.
  const weekStart = (d) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

  function matches(c, skip = []) {
    if (f.q && !skip.includes('q')) {
      const hay = `${c.title} ${c.evidence} ${c.sector} ${c.states.map((s) => STATE_NAMES[s]).join(' ')} ${c.latest.fact}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
    }
    if (f.state && !skip.includes('state') && !c.states.includes(f.state)) return false;
    if (f.sector && !skip.includes('sector') && c.sector !== f.sector) return false;
    if (f.severity && !skip.includes('severity') && c.severity !== f.severity) return false;
    if (f.data && !skip.includes('data') && c.data !== f.data) return false;
    if (f.type && !skip.includes('type') && c.type !== f.type) return false;
    if (f.window && !skip.includes('window') && c.updated < daysAgo(Number(f.window))) return false;
    if (f.week && !skip.includes('week') && weekStart(c.date) !== f.week) return false;
    if (f.group && !skip.includes('group') && !groupBySlug[f.group]?.ids.includes(c.id)) return false;
    return true;
  }

  // ── state <-> URL ────────────────────────────────────────────────
  function readUrl() {
    const p = new URLSearchParams(location.search);
    for (const k of [...FIELDS, 'sort']) if (p.has(k)) f[k] = p.get(k);
    if (f.state && !STATE_NAMES[f.state]) f.state = '';
    if (f.group && !groupBySlug[f.group]) f.group = '';
  }
  function writeUrl() {
    const p = new URLSearchParams(location.search);
    for (const k of [...FIELDS, 'sort']) {
      if (f[k] && !(k === 'sort' && f[k] === 'updated')) p.set(k, f[k]); else p.delete(k);
    }
    const qs = p.toString();
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
  }
  function syncForm() {
    for (const k of FIELDS) if (form.elements[k]) form.elements[k].value = f[k];
    root.querySelector('[data-cx-sort]').value = f.sort;
  }
  function set(changes) {
    Object.assign(f, changes);
    limit = PAGE;
    syncForm();
    writeUrl();
    render();
  }
  const toggle = (k, v) => set({ [k]: f[k] === v ? '' : v });

  // ── render ───────────────────────────────────────────────────────
  function render() {
    const hits = cases.filter((c) => matches(c));
    renderActive();
    renderKpis(hits);
    renderMap();
    renderPanel();
    renderWeeks();
    renderGroups();
    renderMatrix();
    renderResults(hits);
  }

  function renderActive() {
    const el = root.querySelector('[data-cx-active]');
    const on = FIELDS.filter((k) => f[k]);
    el.hidden = !on.length;
    el.replaceChildren(...(on.length ? ['Filtered by: ', ...on.map((k) => {
      const v = k === 'state' ? STATE_NAMES[f[k]] : k === 'data' ? DATA_LABELS[f[k]] : k === 'type' ? TYPE_LABELS[f[k]] : k === 'window' ? `last ${f[k]} days` : k === 'week' ? fmt(f[k]) : k === 'group' ? (groupBySlug[f[k]]?.name ?? f[k]) : f[k];
      return h('button', { type: 'button', onclick: () => set({ [k]: '' }), 'aria-label': `Remove ${LABELS[k]} filter` }, `${LABELS[k]}: ${v} ✕`);
    })] : []));
  }

  function renderKpis(hits) {
    const k = (name, v) => { root.querySelector(`[data-k="${name}"]`).textContent = v; };
    const withData = hits.filter((c) => c.data === 'yes').length;
    k('count', hits.length);
    k('critical', hits.filter((c) => c.severity === 'Critical').length);
    k('states', new Set(hits.flatMap((c) => c.states)).size);
    k('data', hits.length ? `${withData} (${Math.round((100 * withData) / hits.length)}%)` : '0');
    k('newest', hits.length ? fmt(hits.reduce((m, c) => (c.updated > m ? c.updated : m), '')) : '–');
  }

  function stateCounts(skip = ['state']) {
    const counts = {};
    for (const c of cases) if (matches(c, skip)) for (const s of c.states) counts[s] = (counts[s] || 0) + 1;
    return counts;
  }

  function renderMap() {
    const counts = stateCounts();
    for (const a of root.querySelectorAll('.cx-map a[data-state]')) {
      const code = a.dataset.state, n = counts[code] || 0, b = bucket(n);
      const path = a.querySelector('path');
      if (path) {
        path.setAttribute('fill', b.fill);
        path.querySelector('title').textContent = `${STATE_NAMES[code]}: ${plural(n, 'case')}. Select to filter.`;
      }
      a.classList.toggle('is-selected', f.state === code);
      a.setAttribute('aria-label', `${STATE_NAMES[code]}, ${plural(n, 'case')}`);
      a.setAttribute('aria-pressed', String(f.state === code));
    }
    for (const t of root.querySelectorAll('.cx-map text[data-label]')) {
      const code = t.dataset.label, n = counts[code] || 0, ink = bucket(n).ink;
      t.setAttribute('fill', ink);
      t.querySelector('.cx-n').textContent = n ? String(n) : '';
    }
    for (const r of root.querySelectorAll('.cx-map rect[data-swatch]')) r.setAttribute('fill', bucket(counts[r.dataset.swatch] || 0).fill);
    for (const t of root.querySelectorAll('.cx-map text[data-callout]')) {
      const n = counts[t.dataset.callout] || 0;
      t.querySelector('.cx-cn').textContent = n ? ` ${n}` : '';
    }
  }

  function sevBar(list) {
    const n = list.length || 1;
    const counts = LEVELS.map((l) => [l, list.filter((c) => c.severity === l).length]);
    return [
      h('div', { class: 'cx-sevbar', role: 'img', 'aria-label': counts.map(([l, c]) => `${l} ${c}`).join(', ') },
        counts.filter(([, c]) => c).map(([l, c]) => h('span', { style: `width:${(100 * c) / n}%;background:${SEV_COLOR[l]}`, title: `${l}: ${c}` }))),
      h('ul', { class: 'cx-sevkey' }, counts.map(([l, c]) => h('li', {}, h('i', { style: `background:${SEV_COLOR[l]}` }), `${l} ${c}`))),
    ];
  }

  function renderPanel() {
    const panel = root.querySelector('[data-cx-panel]');
    if (f.state) {
      const list = cases.filter((c) => matches(c)).sort((a, b) => b.updated.localeCompare(a.updated));
      const sectors = Object.entries(list.reduce((m, c) => ((m[c.sector] = (m[c.sector] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
      const data = list.filter((c) => c.data === 'yes').length;
      panel.replaceChildren(
        h('p', { class: 'cx-kicker' }, 'Selected state'),
        h('h4', {}, STATE_NAMES[f.state]),
        h('p', {}, `${plural(list.length, 'reviewed case')} with the current filters. Customer or personal data confirmed exposed in ${data}.`),
        ...sevBar(list),
        sectors.length ? h('p', {}, h('b', {}, 'Sectors: '), ...sectors.slice(0, 4).flatMap(([s, n], i) => [i ? ', ' : '', h('button', { type: 'button', class: 'cx-linkish', onclick: () => toggle('sector', s) }, `${s} (${n})`)])) : null,
        list.length ? h('p', { class: 'cx-kicker' }, 'Most recent') : null,
        list.length ? h('ol', {}, list.slice(0, 5).map((c) => h('li', {}, h('a', { href: caseUrl(c.id) }, c.title), ` · ${fmt(c.updated)}`))) : null,
        h('p', {}, h('button', { type: 'button', class: 'cx-linkish', onclick: () => root.querySelector('[data-cx-results]').scrollIntoView({ behavior: 'smooth', block: 'start' }) }, `See all ${list.length} below`), ' · ',
          h('button', { type: 'button', class: 'cx-linkish', onclick: () => set({ state: '' }) }, 'Clear state')),
      );
    } else {
      const counts = Object.entries(stateCounts()).sort((a, b) => b[1] - a[1] || STATE_NAMES[a[0]].localeCompare(STATE_NAMES[b[0]]));
      const list = cases.filter((c) => matches(c));
      panel.replaceChildren(
        h('p', { class: 'cx-kicker' }, 'Select a state'),
        h('h4', {}, 'Click any state on the map'),
        h('p', {}, 'The list, the table and the numbers narrow to that state. Severity mix for the current view:'),
        ...sevBar(list),
        h('p', { class: 'cx-kicker' }, 'Most cases'),
        counts.length ? h('ol', {}, counts.slice(0, 8).map(([code, n]) => h('li', {}, h('button', { type: 'button', class: 'cx-linkish', onclick: () => set({ state: code }) }, STATE_NAMES[code]), ` ${n}`))) : h('p', {}, 'No cases match the current filters.'),
      );
    }
  }

  function renderWeeks() {
    const box = root.querySelector('[data-cx-weeks]');
    const NS = 'http://www.w3.org/2000/svg';
    const s = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v); el.append(...kids.flat().filter((k) => k != null)); return el; };
    const last = weekStart(today);
    const weeks = Array.from({ length: 16 }, (_, i) => addDays(last, (i - 15) * 7));
    const list = cases.filter((c) => matches(c, ['week']));
    const byWeek = Object.fromEntries(weeks.map((w) => [w, LEVELS.map((l) => [l, 0]).concat([['Unrated', 0]])]));
    for (const c of list) { const row = byWeek[weekStart(c.date)]; if (row) row.find(([l]) => l === (c.severity || 'Unrated'))[1]++; }
    const totals = weeks.map((w) => byWeek[w].reduce((n, [, v]) => n + v, 0));
    const max = Math.max(4, ...totals);
    const W = 800, H = 230, L = 34, B = 30, T = 14, bw = (W - L) / weeks.length;
    const y = (v) => H - B - ((H - B - T) * v) / max;
    const ticks = [0, Math.round(max / 2), max];
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Reviewed cases by week of first disclosure' },
      ticks.map((t) => s('g', {}, s('line', { x1: L, x2: W, y1: y(t), y2: y(t), stroke: '#3a2e27' }), s('text', { x: L - 6, y: y(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#bfb2a8' }, String(t)))),
      weeks.map((w, i) => {
        const x = L + i * bw, segs = []; let acc = 0;
        for (const [l, v] of byWeek[w]) { if (!v) continue; segs.push(s('rect', { x: x + bw * 0.18, width: bw * 0.64, y: y(acc + v), height: y(acc) - y(acc + v), fill: SEV_COLOR[l] ?? '#7d6a5f', rx: 2 })); acc += v; }
        const g = s('g', { class: `cx-week${f.week === w ? ' is-on' : ''}`, tabindex: 0, role: 'button', 'aria-pressed': String(f.week === w), 'aria-label': `Week of ${fmt(w)}: ${plural(totals[i], 'case')}` },
          s('rect', { class: 'cx-week-bg', x: x + 2, y: T - 6, width: bw - 4, height: H - B - T + 6, fill: 'transparent', rx: 4 }),
          segs,
          totals[i] ? s('text', { x: x + bw / 2, y: y(totals[i]) - 4, 'text-anchor': 'middle', 'font-size': 11, fill: '#f4f0ec' }, String(totals[i])) : null,
          i % 2 === 1 || weeks.length < 10 ? s('text', { x: x + bw / 2, y: H - 10, 'text-anchor': 'middle', 'font-size': 11, fill: '#bfb2a8' }, fmt(w).replace(/, \d{4}$/, '')) : null,
          s('title', {}, `Week of ${fmt(w)}: ${byWeek[w].filter(([, v]) => v).map(([l, v]) => `${l} ${v}`).join(', ') || 'no cases'}`));
        const pick = () => toggle('week', w);
        g.addEventListener('click', pick);
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        return g;
      }));
    const older = list.filter((c) => weekStart(c.date) < weeks[0]).length;
    box.replaceChildren(svg, h('p', { class: 'cx-note' }, older ? `${plural(older, 'matching case')} first disclosed before ${fmt(weeks[0])} ${older === 1 ? 'is' : 'are'} not shown in the chart but stay in the list below.` : ''));
  }

  // Short organization label for a case node, taken from the start of its title.
  function shortName(title) {
    let t = title.replace(/\s*\([^)]*\)/g, '');
    if (/^Reuters:/.test(t)) t = t.replace(/^Reuters:\s*/, '');
    t = t.split(/:|;|,| says | reports | confirms | takes | tells | discloses | notifies | investigates | details | keeps | mails | suspends | acknowledges | restricts | quarantines | blocked | respond | hit /)[0].trim();
    return t;
  }
  function wrapLabel(text, max = 15) {
    const lines = []; let line = '';
    for (const w of text.split(' ')) {
      if ((line ? `${line} ${w}` : w).length <= max) { line = line ? `${line} ${w}` : w; continue; }
      if (line) lines.push(line);
      line = w;
      if (lines.length === 2) break;
    }
    if (line && lines.length < 2) lines.push(line);
    if (lines.join(' ').length < text.length) lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s,.;:]+$/, '')}…`;
    return lines;
  }

  function renderGroups() {
    const box = root.querySelector('[data-cx-groups]');
    if (!box || !GROUPS?.length) return;
    const NS = 'http://www.w3.org/2000/svg';
    const s = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v); el.append(...kids.flat().filter((k) => k != null)); return el; };
    const W = 420, H = 270, cx = W / 2, cy = H / 2, R = 82;
    box.replaceChildren(...GROUPS.map((g) => {
      const key = slug(g.name), on = f.group === key;
      const members = g.ids.map((id) => byId[id]).filter(Boolean);
      const inView = members.filter((c) => matches(c, ['group']));
      const pick = () => toggle('group', key);
      const nodes = members.map((c, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / members.length;
        const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
        const cos = Math.cos(a), sin = Math.sin(a);
        const anchor = cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle';
        const lx = cx + (R + 15) * cos, lines = wrapLabel(shortName(c.title));
        const ly = cy + (R + 15) * sin + (sin > 0.25 ? 10 : sin < -0.25 ? -4 - (lines.length - 1) * 16 : 5 - ((lines.length - 1) * 16) / 2);
        return s('a', { href: caseUrl(c.id), class: inView.includes(c) ? null : 'is-out', 'aria-label': c.title },
          s('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: '#594031', 'stroke-width': 1.5 }),
          s('circle', { cx: x, cy: y, r: 10, fill: SEV_COLOR[c.severity] ?? '#7d6a5f', stroke: '#1c1917', 'stroke-width': 2 }),
          s('text', { x: lx, y: ly, 'text-anchor': anchor, 'font-size': 15, fill: '#e6dbd2' }, lines.map((l, j) => s('tspan', { x: lx, dy: j ? 16 : 0 }, l))),
          s('title', {}, `${c.title}${c.severity ? ` (${c.severity})` : ''}`));
      });
      // Draw spokes under every node: lines first, then the hub, then circles and labels.
      const spokes = nodes.map((n) => n.querySelector('line'));
      spokes.forEach((l) => l.remove());
      const hub = s('g', { role: 'button', tabindex: 0, 'aria-pressed': String(on), 'aria-label': `Filter to ${g.name}`, style: 'cursor:pointer' },
        s('circle', { cx, cy, r: 30, fill: on ? '#f29a5f' : '#3a2a22', stroke: '#f29a5f', 'stroke-width': 2 }),
        s('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: on ? '#1a120d' : '#f4f0ec' }, String(members.length)),
        s('title', {}, `Filter to ${g.name}`));
      hub.addEventListener('click', pick);
      hub.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': `${g.name}: ${plural(members.length, 'case')}` }, spokes, nodes, hub);
      return h('article', { class: `cx-group${on ? ' is-on' : ''}` },
        h('p', { class: 'cx-group-kind' }, g.kind),
        h('h4', {}, h('button', { type: 'button', onclick: pick, 'aria-pressed': String(on) }, g.name)),
        svg,
        h('p', { class: 'cx-group-count' }, `${plural(members.length, 'case')}${inView.length !== members.length ? ` · ${inView.length} match the current filters` : ''}`));
    }));
  }

  function renderMatrix() {
    const table = root.querySelector('[data-cx-matrix]');
    const list = cases.filter((c) => matches(c, ['sector', 'severity']));
    const sectors = Object.entries(list.reduce((m, c) => ((m[c.sector || 'Untagged'] = (m[c.sector || 'Untagged'] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
    const cell = (s, l) => list.filter((c) => (c.sector || 'Untagged') === s && c.severity === l).length;
    const max = Math.max(1, ...sectors.flatMap(([s]) => LEVELS.map((l) => cell(s, l))));
    const shade = (n) => (n ? `background:color-mix(in srgb, #f29a5f ${Math.round(18 + 70 * (n / max))}%, #1c1917);color:${n / max > 0.55 ? '#1a120d' : '#f4f0ec'}` : '');
    table.replaceChildren(
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Sector'),
        LEVELS.map((l) => h('th', { scope: 'col', class: 'num' }, h('button', { type: 'button', onclick: () => toggle('severity', l), 'aria-pressed': String(f.severity === l) }, l))),
        h('th', { scope: 'col', class: 'num' }, 'Total'), h('th', { scope: 'col', class: 'num' }, 'Data exposed'))),
      h('tbody', {}, sectors.length ? sectors.map(([s, total]) => h('tr', { class: f.sector === s ? 'is-on' : null },
        h('th', { scope: 'row' }, h('button', { type: 'button', onclick: () => toggle('sector', s), 'aria-pressed': String(f.sector === s) }, s)),
        LEVELS.map((l) => {
          const n = cell(s, l);
          return h('td', { class: `num cell${f.sector === s && f.severity === l ? ' is-on' : ''}`, style: shade(n) },
            n ? h('button', { type: 'button', onclick: () => (f.sector === s && f.severity === l ? set({ sector: '', severity: '' }) : set({ sector: s, severity: l })), 'aria-label': `${s}, ${l}: ${n}` }, n) : '');
        }),
        h('td', { class: 'num total' }, total),
        h('td', { class: 'num' }, list.filter((c) => (c.sector || 'Untagged') === s && c.data === 'yes').length),
      )) : h('tr', {}, h('td', { colspan: LEVELS.length + 3, class: 'cx-empty' }, 'No cases match the current filters.'))),
    );
  }

  function sorted(hits) {
    const by = {
      updated: (a, b) => b.updated.localeCompare(a.updated) || b.date.localeCompare(a.date),
      severity: (a, b) => sevRank(a.severity) - sevRank(b.severity) || b.updated.localeCompare(a.updated),
      date: (a, b) => b.date.localeCompare(a.date) || b.updated.localeCompare(a.updated),
    }[f.sort] ?? ((a, b) => b.updated.localeCompare(a.updated));
    return [...hits].sort(by);
  }

  function brief(id) {
    const node = document.getElementById(id)?.querySelector('[data-brief]');
    try { return node ? JSON.parse(node.textContent) : null; } catch { return null; }
  }

  function detail(c) {
    const b = brief(c.id);
    const kids = [];
    if (b) {
      kids.push(h('dl', {},
        [['What happened', b.happened], ['What was affected', b.affected], ['Who confirmed it', b.confirmed], ['What is still unknown', b.unknown]]
          .filter(([, v]) => v).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))));
      if (b.timeline?.length) kids.push(h('div', {}, h('b', {}, 'How it developed'), h('ol', {}, [...b.timeline].reverse().slice(0, 6).map((t) =>
        h('li', {}, `${fmt(t.date)}: `, h('b', {}, `${t.kind}. `), t.fact, ' ', h('a', { href: t.source.url, target: '_blank', rel: 'noopener noreferrer' }, t.source.label))))));
      if (b.sources?.length) kids.push(h('div', {}, h('b', {}, 'Sources'), h('ul', {}, b.sources.map((s) => h('li', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.label))))));
    } else {
      kids.push(h('p', {}, h('b', {}, `${c.latest.kind}. `), c.latest.fact));
    }
    if (c.lens) kids.push(h('div', { class: 'cx-lens' }, h('b', {}, 'Where authority applies (Jochanni Labs analysis): '), c.lens));
    for (const g of c.related) kids.push(h('div', {}, h('b', {}, `Related: ${g.name}`), h('ul', {}, g.cases.map(([id, t]) => h('li', {}, h('a', { href: caseUrl(id) }, t))))));
    const status = h('span', { class: 'cx-status', role: 'status' });
    kids.push(h('div', { class: 'cx-row' },
      h('a', { href: caseUrl(c.id) }, 'Open the full case page'),
      h('button', { type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(new URL(caseUrl(c.id), location.origin).href); status.textContent = 'Link copied'; } catch { status.textContent = 'Copy failed'; }
        setTimeout(() => { status.textContent = ''; }, 2500);
      } }, 'Copy case link'),
      status));
    return h('div', { class: 'cx-detail' }, kids);
  }

  function renderResults(hits) {
    const list = sorted(hits);
    root.querySelector('[data-cx-results-title]').textContent = `${plural(list.length, 'case')}${FIELDS.some((k) => f[k]) ? ' match' : ''}`;
    const ol = root.querySelector('[data-cx-results]');
    ol.replaceChildren(...(list.length ? list.slice(0, limit).map((c) => {
      const det = h('details', {}, h('summary', {}, 'Details, timeline and sources'));
      det.addEventListener('toggle', () => { if (det.open && det.children.length === 1) det.append(detail(c)); }, { once: false });
      return h('li', {},
        h('p', { class: 'cx-meta' },
          h('time', { datetime: c.updated }, c.updated !== c.date ? `Updated ${fmt(c.updated)}` : fmt(c.date)),
          c.severity ? h('button', { type: 'button', class: `severity-badge severity-${c.severity.toLowerCase()}`, onclick: () => toggle('severity', c.severity), title: `Filter to ${c.severity}` }, c.severity) : null,
          c.sector ? h('span', { class: 'cx-pill' }, c.sector) : null,
          ...c.states.map((s) => h('span', { class: 'cx-pill' }, STATE_NAMES[s])),
          h('span', {}, TYPE_LABELS[c.type]),
          c.data === 'yes' ? h('span', {}, 'Data exposed') : null),
        h('h4', {}, h('a', { href: caseUrl(c.id) }, c.title)),
        h('p', { class: 'cx-ev' }, c.evidence),
        h('p', { class: 'cx-latest' }, h('b', {}, `Latest (${fmt(c.latest.date)}): `), c.latest.fact),
        det);
    }) : [h('li', { class: 'cx-empty' }, 'No cases match these filters. Remove a filter above to widen the view.')]));
    const more = root.querySelector('[data-cx-more]');
    more.hidden = list.length <= limit;
    more.textContent = `Show ${Math.min(PAGE, list.length - limit)} more of ${list.length - limit} remaining`;
  }

  function downloadCsv() {
    const rows = sorted(cases.filter((c) => matches(c)));
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Title', 'First disclosed', 'Latest development', 'Severity', 'Sector', 'States', 'Customer data', 'Type', 'Evidence', 'Latest fact', 'URL'];
    const lines = [head, ...rows.map((c) => [c.title, c.date, c.updated, c.severity, c.sector, c.states.join(' '), DATA_LABELS[c.data], TYPE_LABELS[c.type], c.evidence, c.latest.fact, new URL(caseUrl(c.id), location.origin).href])];
    const blob = new Blob([lines.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `dal-x-reviewed-cases-${today}.csv` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ── wiring ───────────────────────────────────────────────────────
  let typing;
  form.addEventListener('input', (e) => {
    const k = e.target.name;
    if (!FIELDS.includes(k)) return;
    if (k === 'q') { clearTimeout(typing); typing = setTimeout(() => set({ q: e.target.value.trim() }), 200); }
    else set({ [k]: e.target.value });
  });
  root.querySelector('[data-cx-sort]').addEventListener('change', (e) => set({ sort: e.target.value }));
  root.querySelector('[data-cx-reset]').addEventListener('click', () => set({ q: '', state: '', sector: '', severity: '', data: '', type: '', window: '', week: '', group: '', sort: 'updated' }));
  root.querySelector('[data-cx-csv]').addEventListener('click', downloadCsv);
  root.querySelector('[data-cx-copy]').addEventListener('click', async () => {
    const status = root.querySelector('[data-cx-status]');
    const url = new URL(location.href); url.hash = 'explore';
    try { await navigator.clipboard.writeText(url.href); status.textContent = 'Link copied'; } catch { status.textContent = 'Copy failed. Use the address bar.'; }
    setTimeout(() => { status.textContent = ''; }, 2500);
  });
  root.querySelector('[data-cx-more]').addEventListener('click', () => { limit += PAGE; renderResults(cases.filter((c) => matches(c))); });
  root.querySelector('.cx-map svg').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-state]');
    if (!a) return;
    e.preventDefault();
    toggle('state', a.dataset.state);
  });

  readUrl();
  syncForm();
  render();
}
