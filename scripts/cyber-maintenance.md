# US Cybersecurity Update maintenance

Run `python3 scripts/capture_cyber_breaking.py` as part of the daily website maintenance check. It saves already published individual breaking reports from the public DAL-X feed into `public/cybersecurity-data/breaking-report-history.json`. It does not turn a source headline into a reviewed case or put an older headline back into the ticker. Commit any new rows through the site preview and pull request workflow. An empty feed must never erase retained history. Use `--input` to replay a saved public response during troubleshooting.

The 30-day independent lookback can backfill some missed reports. It is not permanent storage and can miss an article a publisher removes before capture. Investigate gaps rather than treating a successful fetch as full coverage. Verify on production using Browse the reports, Breaking report, and All available dates. Do not add roundups or duplicate coverage of the same event without a material reason.

Review material updates from primary organizations, authorities, and courts first. Aim to publish a dated timeline entry within 24 hours of verification. Keep the original disclosure date, describe what actually changed, and preserve distinctions between confirmed compromise, provisional attribution, attempts, and allegations. Unverified counts stay out until supported by a primary disclosure.
