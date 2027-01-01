# Changelog

## 0.4.1 (unreleased)

- The installer, investigation tools and reports now support Ukrainian, English, German, French, Russian and Simplified Chinese.
- Changing the language keeps an unlocked case open and preserves undo history and the timeline position.
- Statement imports recognize local column names. Chinese names and addresses retain their characters during matching.
- Deleting a transaction, ownership record or claim now prompts for that record only.
- Create a backup before editing a case with 0.4.1. Older clients may reject the new automatic connection captions.

## 0.4.0 (unreleased)

- Added a case investigation panel for file metadata, linked text excerpts, duplicate review and manual entity merging.
- Added statement previews for CSV, XLSX and OFX, directed financial flows and time-ordered cycle detection.
- Added dated corporate roles, indirect holdings, claim comparisons and travel checks.
- Added a case audit log and permission-based JSON plugins. See the [guide](docs/INVESTIGATION.md) for examples and limits.
- Back up the database before upgrading. Older versions cannot edit the new case fields.

## 0.3.0

This build follows 2.4.0 with a reset version number. Back up the database before upgrading.

- Added entity profiles with photos, contacts, linked records, sources and event history.
- Added manual hypotheses with supporting, conflicting and unverified evidence.
- Added time-filtered graph analysis, PageRank, clusters, connectors, independent cycles and bounded path search.
- Added case password changes, encrypted .lgcase transfer, full .lgbackup snapshots, redacted reports and Ctrl+L window locking.

## 2.4.0

- Added event playback with dated connection changes and a shared time slider for the graph and map.
- Added an offline map, city suggestions, coordinate entry and straight-line distances between events.
- Added optional password encryption for individual cases, including all revisions and attachments. Database backups retain encryption. Exported files remain unencrypted.
- Added case-specific node and relationship types with icons, colors and text fields.
- Included events and custom properties in reports and added six events to the Aurora example.

## 2.0.0

- Added a Windows x64 desktop launcher, portable package and per-user installer.
- Moved graphs, comments, file contents and history to case-scoped SQLite transactions.
- Added revision checks, restore, automatic backups and an importer for 1.0 workspaces.
- Preserved node positions and existing graphs when adding search results.
- Added a dashboard, case tabs, a minimap, resizable panels, grouping and graph analysis.
- Added evidence checksums, previews, multi-node attachments and case ZIP import.
- Added DOCX, CSV and GraphML exports and updated PDF, HTML and PNG generation.
- Replaced global project routes with the case API documented in docs/API.md.

## 1.0.0

- Initial release of Link Graph.
- Interactive relationship graph with Cytoscape.js.
- Separate local cases with SQLite-backed notes and comments.
- Manual and automated node discovery for GitHub users, repositories, email addresses, and domains.
- Evidence storage for files, folders, links, and screenshots.
- Node and edge editing, search, tags, statuses, comments, and timeline.
- Import/export for JSON and export for PNG, HTML reports, PDF reports, and case ZIP archives.
- Dark and light themes with Ukrainian, English, Russian, German, French, and Chinese interface translations.
