import unittest
from capture_cyber_breaking import collect


def report(title, slug):
    return dict(id=slug, date='2026-11-30T21:00:00Z', title=title, kind='news', sourceId='bleeping',
                source='BleepingComputer', url='https://www.bleepingcomputer.com/news/security/'+slug)


def feed(*rows):
    return dict(version=2, items=list(rows), recentReports=list(rows), archivedBreakingReports=[])


class CaptureTest(unittest.TestCase):
    def test_duplicate_repeats_and_roundups_do_not_accumulate(self):
        first=report('1Password says hacker breached employee GitHub account','first')
        second=report('1Password breached through hijacked employee GitHub account','second')
        wrap=report('News Wrap: College Board investigating AI cyberattack','wrap')
        separate=report('1Password reports unrelated service outage','outage')
        kept=collect([],[],feed(first,second,wrap,separate))
        self.assertEqual({row['id'] for row in kept},{'first','outage'})
        self.assertEqual(collect(kept,[],feed()),kept)
        self.assertEqual(collect(kept,[],feed(first)),kept)

    def test_public_archive_already_covers_identical_report(self):
        first=report('Organization confirms unauthorized access','first')
        self.assertEqual(collect([],[first],feed(first)),[])
