"""Commit published breaking reports to the static archive before source indexes roll over."""
import argparse
import importlib.util
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public/cybersecurity-data'
ENDPOINT = 'https://www.dal-x.com/cybersecurity-data/ticker-feed.json'
SPEC = importlib.util.spec_from_file_location('cyber_feed', ROOT / 'api/cyber-ticker-feed.py')
feed = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(feed)
FIELDS = ('id', 'date', 'title', 'kind', 'sourceId', 'source', 'url', 'note', 'topic')
PUBLIC_IDS = {k: v for k, v in feed.NEWS_HOSTS.items() if k not in feed.ARCHIVE_NEWS}
PUBLIC_IDS['official-breaking'] = {'bsaefiling.fincen.gov', 'newsroom.collegeboard.org'}
PUBLIC_IDS['manual-breaking'] = {'bnonews.com', 'www.cp24.com', 'apnews.com', 'www.bloomberg.com'}


def key(row):
    ref = urlsplit(row['url'])
    return ref.hostname, ref.path.rstrip('/')


def permitted(row):
    if not isinstance(row, dict) or row.get('kind') != 'news':
        return False
    if any(not isinstance(row.get(k), str) or not row[k] for k in FIELDS[:7]):
        return False
    source = row['sourceId']
    hosts = PUBLIC_IDS.get(source)
    if not hosts or len(row['url']) > feed.MAX_NEWS_URL_LENGTH:
        return False
    ref = urlsplit(row['url'])
    if ref.scheme != 'https' or ref.netloc not in ({hosts} if isinstance(hosts, str) else hosts):
        return False
    if ref.hostname == 'www.bloomberg.com' and row['url'] != 'https://www.bloomberg.com/news/articles/2026-12-11/deloitte-us-payroll-data-hacked-in-september-cyber-incident':
        return False
    if source in feed.GOOGLE_NEWS_SOURCES and not ref.path.startswith('/rss/articles/'):
        return False
    return feed.open_news_link(row) and not feed.discovery_only(row)


# Keep duplicate installments out without grouping unrelated stories by organization alone.
def episode(row):
    day = feed.report_day(row['date'])
    if '2026-11-20' <= day <= '2026-12-01':
        title = row['title'].casefold()
        signatures = {
            'onepassword': r'\b1password\b.*(?:internal systems|employee|github|names and emails)',
            'cia-odn': r'(?:unclassified|(?:cia|odn[i]?).*intelligence analysis).*(?:cia|odn[i]?|system)',
            'chainalysis': r'\bchainalysis\b.*(?:breach|cyberattack)',
            'maersk': r'\bmaersk\b.*(?:breach|data theft)',
            'vanderbilt': r'\bvanderbilt\b.*(?:cyberattack|cybersecurity incident)',
        }
        for name, pattern in signatures.items():
            if re.search(pattern,title):
                return name + '-2026-11'
    return feed.current_story(row)


def collect(current, baseline, snapshot):
    if snapshot.get('version') != 2 or any(not isinstance(snapshot.get(k), list) for k in ('items','recentReports','archivedBreakingReports')):
        raise ValueError('Unrecognized public feed format')
    rows = [*current]
    historical = [i for i in [*baseline, *rows] if permitted(i)]
    links = {key(i) for i in historical}
    ids = {i['id'] for i in historical}
    def edition(i):
        return re.sub(r'[^a-z0-9]+', ' ', i['title'].casefold()).strip(), feed.report_day(i['date'])
    editions = {edition(i) for i in historical}
    cycles = {k for i in historical if (k := episode(i))}
    for i in [*snapshot['items'], *snapshot['recentReports'], *snapshot['archivedBreakingReports']]:
        if not permitted(i):
            continue
        cycle = episode(i)
        if key(i) in links or i['id'] in ids or edition(i) in editions or (cycle and cycle in cycles):
            continue
        row = {k:i[k] for k in FIELDS if k in i}
        rows.append(row)
        links.add(key(i)); ids.add(i['id']); editions.add(edition(i))
        if cycle: cycles.add(cycle)
    return sorted(rows,key=lambda i:(feed.timestamp(i['date']), i['id']),reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, help='Use a saved copy of the production feed')
    args = parser.parse_args()
    if args.input:
        snapshot = json.loads(args.input.read_text())
    else:
        with urlopen(ENDPOINT,timeout=35) as response:
            snapshot = json.loads(response.read(feed.MAX_BYTES + 1))
    journal = DATA / 'breaking-report-history.json'
    old = json.loads(journal.read_text())['items'] if journal.exists() else []
    baseline = json.loads((DATA / 'archive-snapshot.json').read_text())['items']
    rows = collect(old,baseline,snapshot)
    if old != rows or not journal.exists():
        journal.write_text(json.dumps(dict(version=1,items=rows),indent=2,ensure_ascii=False)+'\n')
    print(f'{len(rows)-len(old)} breaking reports added; {len(rows)} retained')


if __name__ == '__main__':
    main()
