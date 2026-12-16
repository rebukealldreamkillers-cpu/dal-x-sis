# US Cybersecurity Update maintenance

Run `python3 scripts/capture_cyber_breaking.py` as part of the daily website maintenance check. It saves already published individual breaking reports from the public DAL-X feed into `public/cybersecurity-data/breaking-report-history.json`. It does not turn a source headline into a reviewed case or put an older headline back into the ticker. Commit any new rows through the site preview and pull request workflow. An empty feed must never erase retained history. Use `--input` to replay a saved public response during troubleshooting.

The 30-day independent lookback can backfill some missed reports. It is not permanent storage and can miss an article a publisher removes before capture. Investigate gaps rather than treating a successful fetch as full coverage. Verify on production using Browse the reports, Breaking report, and All available dates. Do not add roundups or duplicate coverage of the same event without a material reason.

Never change the `id` of a reviewed card in `src/data/reviewedIncidents.json` once it is published. Each card has its own page at `/cybersecurity/incidents/<id>/`, and renaming the id breaks that address and its search listing. Update the content, dates and timeline freely; only the id stays fixed.

Review material updates from primary organizations, authorities, and courts first. Aim to publish a dated timeline entry within 24 hours of verification. Keep the original disclosure date, describe what actually changed, and preserve distinctions between confirmed compromise, provisional attribution, attempts, and allegations. Unverified counts stay out until supported by a primary disclosure.

Check the [NSA cybersecurity release index](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Tag/55841/cybersecurity/) directly during advisory review. The ticker does not poll NSA automatically. To publish selected guidance, add the same `advisory` record with `sourceId: nsa` and the original release URL to `snapshot.json` and `archive-snapshot.json`. Preserve the agency publication date and do not add a reviewed incident unless separate evidence qualifies.

## Follow-up: state unemployment portal outages

On the next coverage check, read the [original AP report](https://apnews.com/article/unemployment-systems-offline-cyberattacks-dcaa6e2515043c3442e8b0be5e305b6e), [Maryland BEACON notice](https://beacon.labor.maryland.gov/claimant/) and [U.S. Department of Labor releases](https://www.dol.gov/newsroom/releases) directly. Look for named agencies, restoration, verified scope and official attribution. Keep observed outages separate from compromised systems. A healthy Google News source check is not proof the publisher was indexed: replay the original headline through the parser and compare it with the raw RSS and public archive.

## Direct vendor threat research

On the next coverage check, read [CrowdStrike’s Counter Adversary Operations blog](https://www.crowdstrike.com/en-us/blog/), including its [NemesIIS report](https://www.crowdstrike.com/en-us/blog/crowdstrike-responds-to-exploitation-nemesiis/), and compare material changes with the [Microsoft update](https://msrc.microsoft.com/update-guide/vulnerability/CVE-2026-142748) and the [CISA catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). The ticker does not poll CrowdStrike directly. Record qualifying first-party vendor reporting in the advisory surfaces, keep unattributed victim totals out of the reviewed count, and check for named disclosures before opening a reviewed case.

## Full state source audit

Every 30 days from the last completed full audit, recheck official source availability, connection status and the newest verifiable notice for all 50 states and the District of Columbia. Recheck even the jurisdictions currently listed as unavailable. Record the official link, date field, result and unresolved access issues for each jurisdiction. Advance `auditDate` in `src/components/StateCoverage.astro` only after all 51 jurisdictions have been audited. A verified lack of a usable source can be an audit result; an unverified check is not a completed row. The November 21, 2026 baseline makes the next full audit due December 21, 2026.

Between full audits, continue automatic feed checks and review the periodic registers every seven days. Update affected rows and archive records as verified, without moving the full-audit date.
