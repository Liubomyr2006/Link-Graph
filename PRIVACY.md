# Link Graph privacy policy

Link Graph stores case graphs, comments, uploaded files, revision history, backups and settings on the current computer. The Windows application uses a loopback web server and a local WebView2 profile. The default data location is `%LOCALAPPDATA%\LinkGraph`. The app does not include usage analytics, remote crash reporting or automatic synchronization. Case encryption is optional.

Investigation records include imported statement rows, source excerpts, file metadata, coordinates, corporate roles and claims. JSON, ZIP and encrypted case exports include these fields. The audit log includes the local server account and changes to records. It stays in the database and full backups. A new case import starts a new log.

## Encrypted cases

A password protects investigation records, audit entries, the name, graph, notes, custom fields, events, locations, attachments and stored versions of a case. Case and file IDs, record sizes, version numbers, action names and timestamps remain visible in SQLite. Settings and unprotected cases are readable. The application cannot recover a lost password.

New database backups retain encryption. Protecting a case does not change older backups, original files or previous exports. A .lgcase export and a .lgbackup database snapshot use a separate archive password. Importing .lgcase creates a new encrypted case with that password. Unpacking .lgbackup writes a SQLite copy with the original per-case protection. Regular scheduled backups do not add an archive password.

ZIP, JSON, reports, image exports and downloaded attachments are readable without the case password. JSON includes embedded profile photos. ZIP and JSON import into unprotected cases. Redacted reports keep numbered nodes and connections, which may still be recognizable. Changing a case password does not change any earlier copies. A temporary window lock on an unprotected case is only a screen cover for that session. Keep those files in a secure location. While a case is open, its contents are available to the running application. Operating system temporary files, browser storage and copies on disk may remain outside this protection.

## Network requests

The map, city suggestions and route calculations use [bundled data](static/atlas/LICENSES.txt). Placing a pin or playing back events sends no coordinates to a map provider.

- The optional Companies House plugin opens the company number you enter in the UK public register after confirmation. Document rules and column mappings run locally. Plugin permissions expire when the investigation panel closes.
- A GitHub search or username expansion sends the supplied login or email to the [GitHub API](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The application includes the optional GITHUB_TOKEN in GitHub API requests if configured.
- Domain searches use the configured DNS resolver. Requests to GitHub or another website can also require DNS resolution.
- Requesting page metadata contacts the website specified by the user. Opening an external source uses the system browser. The destination can receive the URL, IP address and normal request headers. Its own privacy policy applies.
- The [Microsoft WebView2 runtime](https://privacy.microsoft.com/privacystatement) and the system browser can process information under their own settings. The packaged application does not send case data to SignPath. Signing infrastructure processes the project installer and build metadata separately.

You can work offline by avoiding lookups and external links. Exporting a case can include personal data and attachments. Review exports before sharing them.

## Removing data

Delete a regular case from the dashboard or unlock a protected case and use the trash button next to Lock. This removes its live records and history. Copies in backups and exported files remain. Windows Settings > Apps > Installed apps > Link Graph > Uninstall removes the installed application. For Portable, close the application and remove its extracted program directory. Both editions use the same local data by default. To remove that data, close all instances, retain any needed backups and remove the data directory and any separate exports. If LINK_GRAPH_HOME is set, check that location instead.

Use [private security reporting](SECURITY.md) for sensitive issues. Do not post case files in public issues.
