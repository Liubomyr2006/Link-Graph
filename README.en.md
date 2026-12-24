# <img src="static/mark.svg" width="32" height="32" alt=""> Link Graph 2.0 Desktop

[Українська](README.md) · [Release v2.0.0](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0) · [Run from source](#run-from-source)

Link Graph lets you map an investigation as you work. Connect a profile to a repository or attach a document to a domain it mentions. If you’re still checking a lead, mark the connection as *Possible*. It appears as a dashed line on the graph.

Each case has its own graph, files and revision history. Everything stays in a local SQLite database. You can work offline without an account.

![The Aurora case in Link Graph with the analysis panel on the right](docs/images/aurora-en.png)

## Windows 10 and 11 (x64)

The [installer](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Setup-x64.exe) adds Link Graph to your Start menu. To use the [portable build](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Portable-x64.zip), extract the whole archive and run `LinkGraph\LinkGraph.exe`. Keep the `_internal` folder next to the executable.

Both builds include Python. If the window won’t open, check that [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) is installed and look for `%LOCALAPPDATA%\LinkGraph\startup.log`.

Both v2.0.0 downloads are **unsigned**. Open PowerShell in your downloads folder and compare the hash of your file with its entry in [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/SHA256SUMS.txt).

```powershell
Get-FileHash .\LinkGraph-2.0.0-* -Algorithm SHA256
```

If the hashes differ, don’t run the file. A matching hash checks file integrity but can’t identify the publisher.

## Open the case in the screenshot

The app starts in Ukrainian. Choose **EN** at the top right, then click **Open example** on the dashboard. This creates a separate case called `Aurora / 01` with fictional data.

There’s no line between `Mira` and `aurora.example`. Pick those two nodes in **Graph analysis** and click **Common neighbors**. Both the project `Aurora` and the repository `Index` light up.

Now pick `Notes` and `Index` and click **Shortest path**. The result is `Notes → Studio → Mira → Index`. The search follows connections in either direction, even when the arrow points the other way.

## Start a case

Click **New case**. Add nodes by hand or enter a GitHub username, email address or domain in the search box on the left. Click **Connect** and pick two nodes to draw a line. Each node has space for a source, notes and your own confidence estimate.

If a document mentions several people, hold `Shift` to select their nodes and click **Add evidence**. You only need to upload the file once. You can check its SHA-256 hash later and preview PNG, JPEG, GIF and PDF files in the app.

**Compare cases** matches nodes by type and label. For example, `Mira` and `mira` match when both are profiles. A username and a profile with the same spelling count as separate records.

<details>
<summary>Keyboard shortcuts, autosave and revision history</summary>

| Keys | Action |
| --- | --- |
| `Ctrl+S` | Save |
| `Ctrl+Z`, `Ctrl+Y` | Undo or redo |
| `F` | Fit the graph to the window |
| `+`, `-` | Zoom in or out |
| `Delete`, `Backspace` | Remove the selection |
| `Esc` | Leave connection mode and clear the selection |

Autosave runs 1.25 seconds after your last edit. Even with autosave off, Link Graph saves before you export, attach a file or switch cases.

If two edits conflict, download the recovery JSON before reloading. To go back to an earlier save, open **Revision history** and click **Restore**. This adds a new revision and keeps the previous ones.

</details>

## Moving to another computer

The installed and portable builds share a database. Copying the Portable folder alone leaves your cases on the old machine.

For a single case, choose **Export → ZIP**. The archive includes the current graph, comments, timeline, active attachments and checksums. Choose **JSON** if you don’t need the file contents. Importing either format starts a new case with its own history.

For every case and its full history, click **Back up database** on the dashboard. Link Graph will show you where it saved the copy.

<details>
<summary>Database location and restore instructions</summary>

The default path is `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` on Windows and `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` on Linux and macOS. Set `LINK_GRAPH_HOME` to use a different directory.

On the first launch each day, Link Graph saves a copy in `backups` if there are any cases. It keeps seven daily copies and all manual backups. Deleting a case leaves earlier backups intact.

To restore a backup, close Link Graph and move the current database somewhere safe. Copy the backup into the data directory as `linkgraph-v2.sqlite3`.

</details>

## Reports and limits

Click the pencil beside the case name to add a description and conclusions. PDF, DOCX and HTML reports use English headings. Export a CSV for a spreadsheet, a PNG for an image or GraphML to open the graph in another editor.

A case can have up to 10,000 nodes and 30,000 connections. Each attachment or JSON document can be up to 25 MiB. ZIP imports are limited to 256 MiB after extraction.

## Migrate from 1.0

Close the old app and copy the entire workspace, including `cases`, `evidence`, `project.json` and `link_graph.db`. Open PowerShell beside the new `LinkGraph.exe` and point it to your copy.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

The importer brings over comments and files referenced by nodes. It imports `project.json` as a separate case. Running the command again with the same path skips cases it already imported.

Version 1.0 could overwrite files that shared a name across cases. Check the attachments and read `%LOCALAPPDATA%\LinkGraph\migration.log` after the import.

## Network access

Username and email searches go to GitHub. You can set `GITHUB_TOKEN` if needed. Domain lookups use DNS. When you request page metadata, Link Graph contacts the site you specify.

The app doesn’t encrypt the database or backups. Review attachments and comments before sharing a case. [Privacy policy](PRIVACY.md)

## Run from source

[![Tests](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml)
[![Windows Desktop](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml)

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

On Windows with Python 3.12 x64, run `Start.cmd` for the desktop app or `.\start.ps1 -Browser` for browser mode. The script installs the dependencies.

On Linux and macOS, use Python 3.12, 3.13 or 3.14 to run the browser version.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open [127.0.0.1:8000](http://127.0.0.1:8000) in your browser. The server has no authentication. Keep it on the loopback interface.

[Tests and builds](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [MIT](LICENSE)

## Code signing policy

Link Graph’s author, [Liubomyr2006](https://github.com/Liubomyr2006), reviews external contributions and manually approves each signing request. The project requires MFA on both GitHub and SignPath. The [signing workflow](docs/SIGNING.md) covers only the Windows installer built on GitHub Actions.

Link Graph has applied to SignPath Foundation. Version 2.0.0 is unsigned. If approved, signed releases will include this credit.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
