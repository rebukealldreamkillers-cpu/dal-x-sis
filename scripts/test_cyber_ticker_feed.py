import importlib.util
from pathlib import Path
import unittest
from xml.etree import ElementTree as ET


SPEC = importlib.util.spec_from_file_location(
    'cyber_ticker_feed', Path(__file__).resolve().parents[1] / 'api' / 'cyber-ticker-feed.py'
)
feed = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(feed)


def rss(*links):
    root = ET.Element('rss')
    channel = ET.SubElement(root, 'channel')
    for link in links:
        item = ET.SubElement(channel, 'item')
        ET.SubElement(item, 'title').text = 'Data breach reported in California'
        ET.SubElement(item, 'source').text = 'BleepingComputer'
        ET.SubElement(item, 'link').text = link
        ET.SubElement(item, 'pubDate').text = 'Sun, 22 Nov 2026 21:30:00 GMT'
    return ET.tostring(root, encoding='utf-8')


class NewsLinksTest(unittest.TestCase):
    def test_keeps_full_google_article_link_and_query(self):
        url = 'https://news.google.com/rss/articles/CBMi' + 'x' * 340 + '?oc=5&ceid=US%3Aen'
        row, = feed.parse('gnews', rss('  ' + url + '  '))
        self.assertEqual(row['url'], url)
        self.assertEqual(row['id'], url)

    def test_skips_invalid_or_oversized_google_links(self):
        self.assertEqual(feed.parse('gnews', rss(
            'https://news.google.com/rss/articles/' + 'x' * feed.MAX_NEWS_URL_LENGTH,
            'https://news.google.com/rss/articles/internal space',
            'https://news.google.com:443/rss/articles/token',
            'https://news.google.com@publisher.example/rss/articles/token',
            'https://news.google.com/rss/search?q=article',
            'http://news.google.com/rss/articles/token',
        )), [])

    def test_keeps_direct_publisher_links_without_tracking_query(self):
        url = 'https://www.bleepingcomputer.com/news/security/' + 'x' * 240
        row, = feed.parse('bleeping', rss(url + '?utm_source=rss'))
        self.assertEqual(row['url'], url)

    def test_incident_disclosure_query_keeps_official_wording(self):
        url = 'https://news.google.com/rss/articles/CBMiFinCEN?oc=5'
        body = rss(url).replace(b'Data breach reported in California', 'US financial crimes bureau discloses ‘cybersecurity incident’'.encode()).replace(b'BleepingComputer', b'The Verge')
        row, = feed.parse('gnewsincident', body)
        self.assertEqual(row['url'], url)
        self.assertEqual(row['title'], 'US financial crimes bureau discloses ‘cybersecurity incident’')
        self.assertTrue(feed.news_quality(row))
        self.assertIn('%22cybersecurity+incident%22', feed.SOURCES['gnewsincident'][1])
        self.assertIn('%22unauthorized+access%22', feed.SOURCES['gnewsincident'][1])

    def test_ap_ai_attack_headline_reaches_breaking_admission(self):
        url = 'https://news.google.com/rss/articles/CBMiUnemployment?oc=5'
        title = 'AI attacks hit at least 17 states’ unemployment systems, 7 take portals offline, AP source says'
        body = rss(url).replace(b'Data breach reported in California', title.encode()).replace(b'BleepingComputer', b'AP News')
        row, = feed.parse('gnewsincident', body)
        result, = feed.cluster_news([dict(row, sourceId='gnewsincident', source=row['outlet'])])
        self.assertEqual(result['title'], title)
        self.assertIn('%22AI+attacks%22', feed.SOURCES['gnewsincident'][1])
        self.assertIn('%22AI+attacks%22', feed.SOURCES['gnewsincidentarchive'][1])

    def test_philadelphia_outlets_use_existing_news_filters(self):
        title = b'Philadelphia Parking Authority suspends payments after cybersecurity incident'
        for outlet in ('PHL17.com', 'NBC10 Philadelphia', 'PhillyVoice', 'KYW Newsradio'):
            with self.subTest(outlet=outlet):
                url = 'https://news.google.com/rss/articles/CBMiPhiladelphia'
                fixture = rss(url).replace(b'Data breach reported in California', title).replace(b'BleepingComputer', outlet.encode())
                row, = feed.parse('gnewsincident', fixture)
                self.assertEqual(row['outlet'], outlet)
                self.assertEqual(len(feed.cluster_news([dict(row, sourceId='gnewsincident', source=outlet)])), 1)
                self.assertEqual(feed.parse('gnewsincident', fixture.replace(title, b'Philadelphia parking rates change')), [])
                self.assertEqual(feed.parse('gnewsincident', fixture.replace(title, b'French hospital reports data breach')), [])
                roundup, = feed.parse('gnewsincident', fixture.replace(title, b'Cybersecurity roundup: hospitals hit by ransomware'))
                self.assertEqual(feed.cluster_news([dict(roundup, sourceId='gnewsincident', source=outlet)]), [])

    def test_audacy_is_only_admitted_from_path_scoped_kyw_feeds(self):
        url = 'https://news.google.com/rss/articles/CBMiKYW'
        fixture = rss(url).replace(b'BleepingComputer', b'Audacy')
        self.assertFalse(feed.open_news_link(dict(sourceId='gnewsincident', source='Audacy')))
        self.assertEqual(feed.parse('gnewsincident', fixture), [])
        for key in ('gnewskyw', 'gnewskywarchive'):
            self.assertIn('site%3Aaudacy.com%2Fkywnewsradio', feed.SOURCES[key][1])
            self.assertEqual(feed.parse(key, fixture.replace(b'Audacy', b'Unrelated outlet')), [])
            row, = feed.parse(key, fixture)
            self.assertEqual(row['outlet'], 'KYW Newsradio')
            results = {name: [row] if name == key else [] for name in feed.SOURCES}
            doc, _, _ = feed.make_snapshot(dict(items=[], sources={}, generatedAt='2026-11-22'), results, {}, feed.timestamp('2026-11-26T22:00:00Z' if key.endswith('archive') else '2026-11-22T22:00:00Z'))
            reports = doc['archivedBreakingReports' if key.endswith('archive') else 'recentReports']
            self.assertEqual([(r['source'], r['sourceId'], r['url']) for r in reports], [('KYW Newsradio', 'gnewsincident', url)])

    def test_philadelphia_payment_outage_headlines_group_only_for_that_day(self):
        rows = [dict(title=title, source=outlet, sourceId='gnewsincident', date='2026-12-28T18:00:00Z',
                     url=f'https://news.google.com/rss/articles/CBMiPPA{i}') for i, (outlet, title) in enumerate([
            ('PHL17.com', 'Philadelphia Parking Authority temporarily suspends online, phone payments following cybersecurity incident'),
            ('PhillyVoice', "PPA's payment system shuts down due to cybersecurity incident"),
            ('KYW Newsradio', 'PPA temporarily shuts down payment system due to cybersecurity incident'),
        ])]
        self.assertEqual(len(feed.cluster_news(rows)), 1)
        later = dict(rows[1], date='2027-01-05T18:00:00Z')
        self.assertEqual(len(feed.cluster_news([*rows, later])), 2)

    def test_public_breaking_links_exclude_subscription_only_coverage(self):
        title = 'Example hospital confirms unauthorized access'
        row = dict(title=title, url='https://news.google.com/rss/articles/example',
                   date='2026-11-24T21:00:00+00:00', sourceId='gnewsincident', source='The Verge')
        self.assertEqual(feed.cluster_news([row]), [])
        public = dict(row, source='Associated Press')
        self.assertEqual(feed.cluster_news([row, public])[0]['source'], 'Associated Press')
        direct = dict(row, source='BleepingComputer', sourceId='bleeping',
                      url='https://www.bleepingcomputer.com/news/security/example/')
        self.assertEqual(feed.cluster_news([row, public, direct])[0]['url'], direct['url'])

class VendorAdvisoryTest(unittest.TestCase):
    def test_cloudflare_advisory_is_in_ticker_and_saved_archive(self):
        import json
        seed = json.loads(feed.SEED.read_text())
        archive = json.loads(feed.SEED.with_name('archive-snapshot.json').read_text())
        now = feed.timestamp('2026-12-23T00:44:00Z')
        doc, _, _ = feed.make_snapshot(seed, {k: [] for k in feed.SOURCES}, {}, now)
        item_id = 'cloudflare-ai-attacks-non-production-dec-2026'
        row, = [i for i in doc['items'] if i['id'] == item_id]
        saved, = [i for i in archive['items'] if i['id'] == item_id]
        self.assertEqual(row, saved)
        self.assertEqual(row['kind'], 'advisory')
        self.assertEqual(feed.report_day(row['date']), '2026-12-22')
        self.assertEqual(row['url'], 'https://blog.cloudflare.com/defending-against-ai-powered-cyber-attacks/')

    def test_direct_crowdstrike_record_stays_an_advisory(self):
        import json
        seed = json.loads((Path(__file__).resolve().parents[1] / 'public/cybersecurity-data/snapshot.json').read_text())
        now = feed.timestamp('2026-12-10T02:20:00Z')
        doc, _, _ = feed.make_snapshot(seed, {k: [] for k in feed.SOURCES}, {}, now)
        row, = [i for i in doc['items'] if i['id'] == 'crowdstrike-nemesiis-exploitation-dec-2026']
        self.assertEqual(row['kind'], 'advisory')
        self.assertEqual(row['date'], '2026-12-09')


class NewsDiscoveryTest(unittest.TestCase):
    def test_observed_roundups_do_not_enter_public_surfaces(self):
        titles = [
            'Wake-Up Call: Unreported Ransomware Is Surging',
            'Unauthorized Access: Latest News, Reports & Analysis',
            "A data breach is only the beginning. Here's what criminals may do next",
            'September 2026 Healthcare Data Breach Report',
            'Ransomware Attacks Spike 23% in October with Recovery Taking Weeks',
            'Cybersecurity roundup: hospitals hit by ransomware',
            'News Wrap: College Board investigating AI cyberattack',
            'Overwhelmed cyber firms turn away hack victims as AI-powered attacks surge',
            'Cook County Circuit Court portal down due to cybersecurity incident',
        ]
        now = feed.timestamp('2026-11-29T18:00:00Z')
        results = {k: [] for k in feed.SOURCES}
        results['gnews'] = [dict(title=title, outlet='CBS News', date='2026-11-29T17:00:00Z',
                                 id=str(i), url=f'https://news.google.com/rss/articles/{i}') for i, title in enumerate(titles)]
        doc, _, _ = feed.make_snapshot(dict(items=[], sources={}, generatedAt='2026-11-29'), results, {}, now)
        self.assertCountEqual([i['title'] for i in doc['discoveryReports']], titles[:-1])
        self.assertEqual([i['title'] for i in doc['items']], titles[-1:])
        self.assertEqual([i['title'] for i in doc['recentReports']], titles[-1:])
        self.assertEqual(doc['dailyBrief']['days']['2026-11-29']['byType'], {'news': 1})

    def test_roundup_is_retained_by_the_parser_for_discovery(self):
        body = rss('https://news.google.com/rss/articles/example').replace(b'Data breach reported in California', b'Unauthorized Access: Latest News, Reports &amp; Analysis')
        row, = feed.parse('gnews', body)
        self.assertTrue(feed.discovery_only(row))

    def test_generic_similarity_does_not_merge_unrelated_incidents(self):
        titles = ['Alpha hospital discloses customer data breach', 'Beta hospital discloses customer data breach']
        rows = [dict(title=t, source='BleepingComputer', sourceId='bleeping', date='2026-11-29T17:00:00Z', url=f'https://www.bleepingcomputer.com/news/{i}') for i, t in enumerate(titles)]
        self.assertEqual(len(feed.cluster_news(rows)), 2)

    def test_cook_county_synonyms_group_this_cycle_only(self):
        title = ['Cook Co. Circuit Court online portal down due to cybersecurity incident',
                 'Cook County Circuit Court Clerk hit with service disruption after cybersecurity incident']
        rows = [dict(title=t, source='CBS News', sourceId='gnews', date='2026-11-29T17:00:00Z', url=f'https://news.google.com/rss/articles/{i}') for i, t in enumerate(title)]
        self.assertEqual(len(feed.cluster_news(rows)), 1)


    def test_older_reports_survive_in_history_without_reentering_ticker(self):
        now = feed.timestamp('2026-11-29T23:00:00Z')
        results = {k: [] for k in feed.SOURCES}
        titles = ['Example University discloses November data breach',
                  'Cybersecurity roundup: hospitals hit by ransomware',
                  'FIFA confirms unauthorized access to personal information']
        results['gnewsarchive'] = [dict(title=t, outlet='AP News', date='2026-11-25T20:00:00Z',
                                        id=str(i), url=f'https://news.google.com/rss/articles/{i}') for i,t in enumerate(titles)]
        seed = dict(items=[], sources={}, generatedAt='2026-11-29',
                    reviewedNewsCycles=[dict(fromDate='2026-11-25', throughDate='2026-11-28', name='FIFA')])
        doc, _, _ = feed.make_snapshot(seed, results, {}, now)
        self.assertEqual([r['title'] for r in doc['archivedBreakingReports']], titles[:1])
        self.assertEqual(doc['archivedBreakingReports'][0]['sourceId'], 'gnews')
        self.assertEqual(doc['items'], [])
        self.assertEqual(doc['recentReports'], [])


class CuratedAdvisoryTest(unittest.TestCase):
    def test_nsa_advisory_is_in_ticker_and_saved_archive_not_live_incident_records(self):
        import json

        seed = json.loads(feed.SEED.read_text())
        archive = json.loads(feed.SEED.with_name('archive-snapshot.json').read_text())
        now = feed.timestamp('2026-12-03T02:22:00Z')
        result, _, _ = feed.make_snapshot(seed, dict.fromkeys(feed.SOURCES, []), {}, now)
        match = lambda row: row['sourceId'] == 'nsa' and '/4662430/' in row['url']
        row, = filter(match, result['items'])
        self.assertEqual(row['kind'], 'advisory')
        self.assertEqual(row['date'], '2026-12-02')
        self.assertEqual(row, next(filter(match, archive['items'])))
        self.assertFalse(any(map(match, result['publicRecords'])))
        self.assertNotIn('nsa', result['feedHealth'])


if __name__ == '__main__':
    unittest.main()
