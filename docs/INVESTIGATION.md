# Link Graph 0.4.1

Back up your SQLite database before running this version. Opening an older case keeps its existing records. Saving adds fields that older builds cannot edit. Use an isolated LINK_GRAPH_HOME directory to try a copy.

Open a case and choose **Investigation**. The language selector supports Ukrainian, English, German, French, Russian and Simplified Chinese. Switching languages keeps the current case unlocked. Its changes create saved revisions even if autosave is off. Restore an earlier revision to undo a merge or import.

## Try the included cases

1. Import [ownership.json](../examples/ownership.json) from the dashboard. The names and events are fictional.
2. In **Corporate records**, choose Person A and a date after January 1, 2026. Follow the three links to Logistics GmbH. Multiplying 60%, 80% and 50% gives a 24% indirect share.
3. In **Contradictions**, check the Berlin and Paris events for the same profile, 20 minutes apart.
4. In **Entity resolution**, compare the two spellings and the initial. Inspect the sources and select the record to keep, or dismiss the pair.
5. In **Financial flows**, preview [statement.csv](../examples/statement.csv), then import the valid rows. Open the EUR cycle and compare the first transfer of 50,000 with the last transfer of 48,900. The USD payment stays separate.

## Statements

The parser reads CSV, the first XLSX worksheet and OFX bank or credit card transactions. Use UTF-8 CSV with a header. Dates in YYYY-MM-DD format and amounts without thousands separators are the least ambiguous. Use positive amounts with explicit directions.

| Column | Meaning |
| --- | --- |
| date | Booking date |
| from, to | Sender and recipient. Use stable account identifiers where available. |
| amount | Decimal amount, up to six fractional digits |
| currency | Three-letter code |
| id | Optional bank reference |

Alternatively use account and counterparty instead of from and to. A negative amount is a debit to the counterparty, a positive amount is a credit to the account. OFX needs an account number, currency, posting date, signed amount and counterparty account, name or memo. Descriptions can vary between statements, so check the preview. Keep the original file as an attachment if you need it later.

A preview lists invalid rows and skips transactions already present by normalized content and occurrence number. Identical rows in the same statement remain separate. Verify overlapping statements before importing. Limit per statement is 12 MiB and 30,000 rows. The case also has a 30,000 transfer limit.

Filter by currency and inclusive dates. Turnover sums transfers. No exchange rate is applied. Flags identify candidates for review.

- A transit account forwards 90% to 100% of an incoming amount to another party within two calendar days.
- A large payment reaches five times the median amount with at least four payments in the selection. A frequency flag requires at least five outgoing transfers in one day and three times the median active sender-day count.
- A cycle returns to the first sender in two to five transfers within 30 days. Same-day order follows import order. The closing amount is the observed payment, not a tracing of specific funds. Search stops at 120,000 comparisons per currency and reports up to 200 cycles. Charts show the first 100 flows.

## Files and text

Attach a folder or individual files to a case, reopen **Investigation** and choose **Scan all**. Uploads commit in batches of up to 500 files or 96 MiB. Cancelling leaves completed batches in place. Each attachment is limited to 25 MiB. Case JSON, including findings, is limited to 25 MiB. Large investigations may require separate cases. Encrypted archives and ZIP imports retain the 256 MiB limit.

The scan checks SHA-256 against the stored file, identifies common formats by content and reads available EXIF, PDF and Office metadata. A dHash distance of at most six bits and similar brightness suggest visual similarity. This compares the first 1,200 distinct images and shows one close match per image. Confirm matches visually. Only a separate comparison against a trusted original can establish provenance.

Times with offsets are converted to UTC. For camera clocks without offsets, enter minutes east of UTC, for example 60 for UTC+1. Split mixed time zones into separate cases or correct individual events. GPS points without a date appear on the map without joining the route. An attached profile is a lead to review, not proof the person was at the location.

**Document findings** extracts candidates using local text patterns. Check snippets before creating nodes. Each node links back to a source file. PDF citations open the page. DOCX identifies paragraphs and counts available page breaks, so the page can differ from Word. XLSX uses worksheet and cell, plain text uses line numbers. Scanned pages without embedded text require separate OCR. Encrypted documents may have to be unlocked separately. Limits per file include 300 PDF pages, 50,000 text blocks, 2 million characters, 200,000 characters per block and 500 findings. Office archives are limited to 48 MiB expanded.

## Entities, ownership and conflicts

Name matching uses normalized spellings, selected transliterations, aliases and initials. Contacts, organizations, custom fields and birth claims supply additional signals. The initial alone is weak evidence. Common groups over 100 entries are skipped. The candidate list is capped at 500. A merge moves notes, references and linked evidence to the chosen profile. Its photo wins if both have photos. Self-links disappear. Resolve ownership links between two profiles before merging them.

Record roles separately from ordinary graph edges. Use dated owner or parent entries for ownership percentages, founder or director entries for non-equity roles. End dates are inclusive. Close the previous record before entering a new share. The analysis sums simple paths up to 16 edges and 3,000 paths or cycles. Check circular structures, duplicate entries and overlapping percentages manually. Shared addresses come from address claims and address properties.

Claims compare values for the same entity, field and topic. Use the same topic for competing accounts of one event and different topics for different time periods. Reliability is a user assessment from 0 to 100. Higher ratings appear first. Travel alerts compare consecutive geolocated events for a participant, at least 1 km apart, against a configurable straight-line speed. Also check overlapping holdings, shares above 100% and inconsistent transfers with the same sender and reference. Up to 500 alerts appear per review.

## Audit log

Saved revisions record the local server account, UTC time, action, affected IDs and changed fields. Successful unlocks, password changes and generated case exports also produce records. A generated export does not imply the file was saved by the recipient. The log starts with this version. It cannot reconstruct earlier activity, unsaved edits or individual users sharing one OS account.

Opening the log checks the hash chain, recorded revision bodies and the latest snapshot. Keep the head hash separately if you need to compare it later. The local log cannot detect a complete database rollback on its own. Case encryption covers log contents. Full database backups preserve the log. Importing an individual case starts a separate history. Restoring a saved revision appends a new entry.

## Plugins

Choose a JSON file in **Plugins**, inspect its rules and allow its single permission. Revoke it or close the panel to end access. Up to eight rulesets can be enabled in one session, with up to 12 fields per file and 24 combined fields per operation. These files describe operations supported by the host. They cannot load scripts or provide arbitrary network destinations.

| Example | Permission | Action |
| --- | --- | --- |
| [Invoices](../examples/plugins/invoices.json) | document.text | Extract the text following each literal prefix on the same line. Run the file scan again. |
| [Column aliases](../examples/plugins/columns.json) | statement.columns | Map custom CSV or XLSX headers to day, sender, recipient, currency, amount, reference, account or counterparty. |
| [Companies House](../examples/plugins/companies-house.json) | network.companieshouse | Open the UK register for a manually entered eight-character company number after confirmation. |
