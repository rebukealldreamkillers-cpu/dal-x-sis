import { readReviewedCases } from './cyber-reviewed-data.js';
import { onCyberFeed } from './cyber-live-state.js';
import { breakingStoryKey, indexReport, matchesReport, normalize, stateFilingKey } from './cyber-archive-index.js';

import { dayStamp, reportingDay } from './cyber-reporting-data.js';

const archiveEndpoint = '/cybersecurity-data/archive-snapshot.json';
const historyEndpoint = '/cybersecurity-data/breaking-report-history.json';
const typeNames = { news:'Breaking report', filing:'SEC filing', agency:'Law enforcement announcement', incident:'Reviewed incident', breach:'Breach notice', advisory:'Advisory', kev:'Exploited vulnerability' };
const archiveHosts = {
  'official-breaking':['bsaefiling.fincen.gov','newsroom.collegeboard.org'],
  'manual-breaking':['bnonews.com','www.cp24.com','apnews.com','www.bloomberg.com','www.forbes.com'],
  gnews:['news.google.com'], gnewsincident:['news.google.com'], bleeping:['www.bleepingcomputer.com'], record:['therecord.media'], securityweek:['www.securityweek.com'], cyberscoop:['cyberscoop.com'],
  id:['www.ag.idaho.gov'], sc:['consumer.sc.gov'], in:['www.in.gov'], tx:['oag.my.site.com'],
  mt:['dojmt.gov'], nh:['mm.nh.gov'], ri:['riag.ri.gov'], ne:['nebraska.gov'], il:['databreachnoticetoattorneygeneral.illinoisattorneygeneral.gov'],
  hhs:['ocrportal.hhs.gov'],ia:['www.iowaattorneygeneral.gov'],ma:['www.mass.gov'],sec:['www.sec.gov'],ic3:['www.ic3.gov'],doj:['www.justice.gov'],

  cloudflare:['blog.cloudflare.com'],
  crowdstrike:['www.crowdstrike.com'],
  nsa:['www.nsa.gov'],
  breach:['oag.ca.gov'], wa:['www.atg.wa.gov','agportal-s3bucket.s3.amazonaws.com'],
  or:['justice.oregon.gov'], vt:['ago.vermont.gov'], advisory:['www.cisa.gov'], kev:['www.cisa.gov'],
};
const dayMs = 86_400_000;
const pageSize = 12;
const archiveSource = i => i.kind==='news' ? `publisher:${normalize(i.source)}` : i.sourceId;

function archiveLink(item) {
  if (item.kind === 'incident') return item.sourceId === 'reviewed' && /^#[a-z0-9-]+$/.test(item.url);
  try {
    const u = new URL(item.url);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      (item.sourceId !== 'cloudflare' || (item.kind === 'advisory' && u.href === 'https://blog.cloudflare.com/defending-against-ai-powered-cyber-attacks/')) &&
      (u.hostname !== 'www.bloomberg.com' || u.href === 'https://www.bloomberg.com/news/articles/2026-12-11/deloitte-us-payroll-data-hacked-in-september-cyber-incident') &&
      (u.hostname !== 'www.forbes.com' || u.href === 'https://www.forbes.com/sites/richardnieva/2026/12/15/mercor-hack-google-openai/') &&
      Object.hasOwn(archiveHosts,item.sourceId) && archiveHosts[item.sourceId].includes(u.hostname);
  } catch { return false; }
}

function reportRow(item) {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href=item.url; link.textContent=item.title;
  if (item.kind !== 'incident') { link.target='_blank'; link.rel='noopener noreferrer'; }
  const meta = document.createElement('span'); meta.className='cyber-archive__meta';
  const kind = document.createElement('span'); kind.className='cyber-archive__type'; kind.textContent=typeNames[item.kind];
  const date = document.createElement('time'); date.dateTime=item.date; date.textContent=reportingDay(item.date);
  const source = document.createElement('span'); source.textContent=item.source;
  meta.append(kind,source,date);
  if (item.topic === 'ai-agent-security' || item.topic === 'national-cyber') {
    const topicLabel = document.createElement('span'); topicLabel.textContent = item.topic === 'ai-agent-security' ? 'AI agent security' : item.coverage === 'cross-border' ? 'Cross-border cyber incident' : 'National cyber incident'; meta.append(topicLabel);
    if (typeof item.evidence === 'string') { const evidence = document.createElement('span'); evidence.textContent = item.evidence; meta.append(evidence); }
  }
  row.append(meta,link);
  if (typeof item.note === 'string') { const note = document.createElement('span'); note.className='cyber-archive__meta'; note.textContent=item.note; row.append(note); }
  return row;
}

async function initArchive(root) {
  const control=root.querySelector('.cyber-archive__controls'), status=root.querySelector('.cyber-archive__status');
  const results=root.querySelector('.cyber-archive__results'), more=root.querySelector('.cyber-archive__more');
  const field=(name)=>root.querySelector(`[data-filter="${name}"]`);
  const query=field('query'), kind=field('kind'), source=field('source'), days=field('days'), topic=field('topic');
  const load = async (endpoint) => {
    const response = await fetch(endpoint,{cache:'no-cache',signal:AbortSignal.timeout(5000)});
    if(!response.ok) throw new Error('Archive unavailable');
    const doc = await response.json();
    if(doc?.version!==1 || !Array.isArray(doc.items)) throw new Error('Invalid archive');
    return doc.items;
  };
  const [published,history] = await Promise.allSettled([load(archiveEndpoint),load(historyEndpoint)]);
  const savedAvailable=published.status==='fulfilled' && history.status==='fulfilled';
  const savedRows=[...(published.value ?? []),...(history.value ?? [])];
  const freshness=root.querySelector('[data-archive-freshness]');
  if (!savedAvailable) freshness.textContent='Part of the published archive is unavailable. Reviewed cases remain searchable.';
  let now=dayStamp(reportingDay(new Date().toISOString())), items=[], liveRows=[];
  const valid=i=>i && typeof i.id==='string' && typeof i.title==='string' && typeof i.source==='string' &&
    Object.hasOwn(typeNames,i.kind) && Number.isFinite(Date.parse(i.date)) && archiveLink(i);
  const saved=savedRows.filter(i=>valid(i) && i.kind!=='incident');
  function reviewedItems() {
    return readReviewedCases().map(c => {
      return { id:c.id, title:c.title, date:c.lastUpdated, url:`#${c.id}`, sourceId:'reviewed', source:'DAL-X reviewed coverage', kind:'incident',
        topic:c.topic, coverage:c.coverage, evidence:c.evidence, links:c.sources.map(s=>s.url),
        searchDetails:[c.happened,c.affected,c.confirmed,...c.sources.map(s=>s.label)].join(' ') };
    }).filter(valid);
  }
  function setItems() {
    const sharedListings=new Set(['or','vt','hhs','ma','tx','in','il','nh','ri','mt','ne']);
    const key=i=>{
      if (i.kind==='incident') return `reviewed:${i.id}`;
      const story=breakingStoryKey(i);
      if(story) return story;
      const filing=stateFilingKey(i);
      if(filing) return filing;
      const u=new URL(i.url);
      const keyedByRecord=!sharedListings.has(i.sourceId) && !['/','/privacy/databreach/list','/identity-theft-unit/security-breach-notices','/consumer-protection/security-breaches/','/data-breach-notifications'].includes(u.pathname);
      return keyedByRecord ? `${i.sourceId}:${u.hostname}${u.pathname.replace(/\/$/,'')}${u.search}` : `${i.sourceId}:${normalize(i.title)}:${reportingDay(i.date)}`;
    };
    const reviewed=reviewedItems();
    const linkKey=raw=>{ const u=new URL(raw); return `${u.hostname}${u.pathname.replace(/\/$/,'')}${u.search}`; };
    const reviewedUrls=new Set(reviewed.flatMap(i=>i.links.map(linkKey)));
    const collected=new Map();
    for (const i of [...saved,...liveRows.filter(valid),...reviewed]) {
      if(i.kind==='news' && reviewedUrls.has(linkKey(i.url))) continue;
      const k=key(i), prior=collected.get(k);
      collected.set(k,prior ? {...prior,...i,topic:i.topic || prior.topic} : i);
    }
    items=[...collected.values()].sort((a,b)=>reportingDay(b.date).localeCompare(reportingDay(a.date)) ||
        Number(b.kind==='incident')-Number(a.kind==='incident') || Date.parse(b.date)-Date.parse(a.date))
      .map(i=>({...i,day:dayStamp(reportingDay(i.date)),searchText:indexReport(i,`${i.title} ${i.source} ${typeNames[i.kind]} ${i.note ?? ''} ${i.evidence ?? ''} ${i.searchDetails ?? ''} ${i.coverage === 'cross-border' ? 'Cross-border cyber incident' : ''} ${i.topic === 'ai-agent-security' ? 'AI agent security' : i.topic === 'national-cyber' ? 'National cyber incident' : ''}`)}));
    const known=new Set([...source.options].map(o=>o.value));
    for(const [k,label] of new Map(items.map(i=>[archiveSource(i),i.source])).entries()) {
      if (!known.has(k)) source.add(new Option(label,k));
    }
  }
  setItems();
  control.hidden=false;
  let limit=pageSize;
  function render(focusIndex=-1) {
    const phrase=query.value;
    const since=days.value ? now-(Number(days.value)-1)*dayMs : -Infinity;
    const match=items.filter(i=>(!kind.value || i.kind===kind.value) && (!source.value || archiveSource(i)===source.value) &&
      (!topic.value || i.topic===topic.value) && i.day>=since && i.day<=now && matchesReport(i.searchText,phrase));
    const visible=match.slice(0,limit);
    results.replaceChildren(...visible.map(reportRow));
    more.hidden=match.length<=limit;
    status.textContent=match.length ? `Showing ${visible.length} of ${match.length} ${match.length===1?'report':'reports'}` : 'No matching reports. Try a different search or clear a filter.';
    if(focusIndex>=0) results.children[focusIndex]?.querySelector('a')?.focus();
  }
  function reset(){ limit=pageSize; render(); }
  query.addEventListener('input',reset);
  for(const element of [kind,source,days,topic]) element.addEventListener('change',reset);
  more.addEventListener('click',()=>{const old=limit;limit+=pageSize;render(old);});
  let pendingRender=false;
  function renderWhenReady(){
    pendingRender=results.contains(document.activeElement);
    if(!pendingRender) render();
  }
  results.addEventListener('focusout',()=>queueMicrotask(()=>{if(pendingRender) renderWhenReady();}));
  document.addEventListener('reviewed-refresh',()=>{setItems();renderWhenReady();});
  render();
  onCyberFeed(({feed,delayed})=>{
    if (feed?.recentReports && Array.isArray(feed.recentReports)) {
      now=dayStamp(reportingDay(new Date().toISOString()));
      liveRows=[...(Array.isArray(feed.publicRecords) ? feed.publicRecords : []),...(Array.isArray(feed.archivedBreakingReports) ? feed.archivedBreakingReports : []),...feed.recentReports];
      setItems();
      freshness.textContent=delayed ? 'Searching the archive and last saved public reports. Live refresh delayed.' : savedAvailable ? 'Searching the published archive and recent public reports from the latest source checks.' : 'Part of the published archive is unavailable. Searching available records and reviewed cases.';
      // Keep the user's filter selection and how many rows they opened.
      renderWhenReady();
    } else if(delayed) freshness.textContent=savedAvailable ? 'Live public reports unavailable. The published archive is still searchable.' : 'Some public report sources are unavailable. Available records and reviewed cases remain searchable.';
  });
}

document.querySelectorAll('[data-cyber-archive]').forEach(initArchive);
