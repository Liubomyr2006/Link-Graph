# Link Graph privacy policy

Link Graph stores case graphs, comments, uploaded files, revision history, backups and settings on the current computer. The Windows application uses a loopback web server and a local WebView2 profile. The default data location is `%LOCALAPPDATA%\LinkGraph`. The app does not include usage analytics, remote crash reporting or automatic synchronization. Local reports, databases and backups are not encrypted by the app.

## Network requests

- A GitHub search or username expansion sends the supplied login or email to the [GitHub API](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The application includes the optional GITHUB_TOKEN in GitHub API requests if configured.
- Domain searches use the configured DNS resolver. Requests to GitHub or another website can also require DNS resolution.
- Requesting page metadata contacts the website specified by the user. Opening an external source uses the system browser. The destination can receive the URL, IP address and normal request headers. Its own privacy policy applies.
- The [Microsoft WebView2 runtime](https://privacy.microsoft.com/privacystatement) and the system browser can process information under their own settings. The packaged application does not send case data to SignPath. Signing infrastructure processes the project installer and build metadata separately.

You can work offline by avoiding lookups and external links. Exporting a case can include personal data and attachments. Review exports before sharing them.

## Removing data

Delete a case from the dashboard to remove its live records and history. Copies in backups and exported files remain. Windows Settings > Apps > Installed apps > Link Graph > Uninstall removes the installed application. For Portable, close the application and remove its extracted program directory. Both editions use the same local data by default. To remove that data, close all instances, retain any needed backups and remove the data directory and any separate exports. If LINK_GRAPH_HOME is set, check that location instead.

Use [private security reporting](SECURITY.md) for sensitive issues. Do not post case files in public issues.
