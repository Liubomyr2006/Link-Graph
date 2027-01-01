# <img src="static/mark.svg" width="32" height="32" alt=""> Link Graph Desktop

**English** · [Українська](README.uk.md) · [Deutsch](README.de.md) · [Français](README.fr.md)

[Website](https://liubomyr2006.github.io/Link-Graph/) · [Release v0.3.0](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v0.3.0) · [Run from source](#run-from-source)

**0.4.1 is available from source.** Open **Investigation** in a case to review documents, compare profiles, trace transfers, calculate ownership and check the audit log. See the [guide and sample files](docs/INVESTIGATION.md). The Windows downloads below are for 0.3.0. Back up your database before switching versions.

Link Graph lets you map an investigation as you work. Connect a profile to a repository or attach a document to a domain it mentions. If you’re still checking a lead, mark the connection as *Possible*. It appears as a dashed line on the graph.

Each case has its own graph, files and revision history. Everything stays in a local SQLite database. You can work offline without an account.

![The Aurora case in Link Graph with the analysis panel on the right](docs/images/aurora-en.png)

## Windows 10 and 11 (x64)

Download and run the [installer](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Setup-x64.exe). For [Portable](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Portable-x64.zip), extract the entire archive and run `LinkGraph\LinkGraph.exe`. Keep the `_internal` folder next to the executable.

Both builds include Python. If the window won’t open, check that [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) is installed and look for `%LOCALAPPDATA%\LinkGraph\startup.log`.

Both v0.3.0 downloads are **unsigned**. Open PowerShell in your downloads folder and compare each hash with its entry in [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/SHA256SUMS.txt).

```powershell
Get-FileHash .\LinkGraph-0.3.0-* -Algorithm SHA256
```

If the hashes differ, don’t run the file. A matching hash checks file integrity but can’t identify the publisher.

## Open the case in the screenshot

The app starts in Ukrainian. Choose **English** at the top right, then click **Open example** on the dashboard. This creates a separate case called `Aurora / 01` with fictional data.

There’s no line between `Mira` and `aurora.example`. Pick those two nodes in **Graph analysis** and click **Common neighbors**. Both the project `Aurora` and the repository `Index` light up.

Now pick `Notes` and `Index` and click **Shortest path**. The result is `Notes → Studio → Mira → Index`. The search follows connections in either direction, even when the arrow points the other way.

## Profiles and hypotheses

Choose `Mira` under **Profiles**. Her record brings together aliases, contacts, organizations, places, documents and sources. Choose **Edit** to add a photo. Click an event to jump to that point on the timeline.

![Mira’s profile in the sample case](docs/images/profiles-en.png)

Open the evidence list in **Hypotheses**. Link a fact to a node, attachment or event. Mark each fact as supporting, contradicting or needing verification. You choose the overall status. Removing a linked event or node returns the fact to the verification queue.

![Evidence attached to a hypothesis](docs/images/hypotheses-en.png)

## Analysis at a point in time

Open **Graph analysis** from the timeline to examine the current step. You can also enter a UTC date and time or choose **All links**. The time filter determines which connections count. All nodes stay visible.

![Key nodes and clusters in Aurora](docs/images/network-en.png)

PageRank identifies highly connected nodes with influential neighbors. Colors indicate estimated groups. **Connectors** lists nodes that span groups and cut vertices. **Cycles** shows a basis of independent undirected cycles. To search paths, select two nodes and a depth of 1 to 12 connections. Results show simple paths in batches of 30, with an option to follow arrows.

## Timeline and map

In the example, open **Timeline** and drag the slider to April 2. The connection between `Mira` and `Studio` disappears. Advance to April 5 and it returns. Press play to step through all six events.

![The graph at the time of the last event in Berlin](docs/images/timeline-en.png)

In your own case, connect the nodes first. Choose **New event**, enter a date and time in UTC, then select participants and any connections that started or ended. Connections without events stay visible. Revision history records save times separately.

In **Map**, click a location or choose a city from the suggestions. You can also enter precise coordinates. The route connects locations in chronological order and sums the straight-line distances between consecutive points. Events without coordinates stay in the timeline.

![Six stops from Bonn to Berlin on the offline map](docs/images/map-en.png)

## Protect a case

Choose **Encrypt case** while creating a case or when you have one open. Use at least 10 characters. **There is no password recovery.** Click **Lock** when you step away. The window locks automatically after 15 minutes of inactivity.

A case password protects the name, graph, profiles, hypotheses, comments, previous revisions and attachments. Use the shield button to change it. Enter both the current password and the new one. Other sessions lose access. Earlier copies still use their original passwords.

`Ctrl+L` locks the window. Unlock a protected case with its password. For the dashboard or a regular case, set a temporary window password on first use. This only covers the current window until restart and does not encrypt data on disk. A browser may reserve the shortcut for its address bar.

## Custom types

Open **Custom types → New type**, choose a node or connection, then give it a name, icon and color. Enter one property per line. A station might have a station code and a rail connection might have a train number. Choose your new type when editing a node or connection to fill in those fields. Each case keeps its own definitions.

## Start a case

Click **New case**. Add nodes by hand or enter a GitHub username, email address or domain in the search box on the left. Click **Connect** and pick two nodes to draw a line. Each node has space for a source, notes and your own confidence estimate.

If a document mentions several people, hold `Shift` to select their nodes and click **Add evidence**. You only need to upload the file once. You can check its SHA-256 hash later and preview PNG, JPEG, GIF and PDF files in the app.

**Compare cases** matches nodes by type and label. For example, `Mira` and `mira` match when both are profiles. A username and a profile with the same spelling count as separate records.

<details>
<summary>Keyboard shortcuts, autosave and revision history</summary>

| Keys | Action |
| --- | --- |
| `Ctrl+L` | Lock the window |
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

For one case, choose **Export → Encrypted case (.lgcase)**. Set a separate archive password. The file contains the current snapshot including profiles, hypotheses and active attachments. Choose **Import** on the other computer. The copy starts a fresh revision history and uses the archive password for protection.

**ZIP and JSON exports are unencrypted.** ZIP includes attachments. JSON includes profile pictures but omits separate file contents. Both import as unprotected cases.

For a complete database, choose **Back up database → Encrypt entire database backup**. The `.lgbackup` file includes all cases, revisions, attachments and settings. Select **Unpack .lgbackup**, enter the archive password and save the recovered SQLite file separately. Individual case passwords still apply. The live database is left untouched. Both encrypted formats have a 256 MiB limit.

<details>
<summary>Database location and restore instructions</summary>

The default path is `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` on Windows and `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` on Linux and macOS. Set `LINK_GRAPH_HOME` to use a different directory.

On the first launch each day, Link Graph saves a copy in `backups` if there are any cases. It keeps seven daily copies and all manual backups. Deleting a case leaves earlier backups intact.

To restore a backup, close Link Graph and move the current database somewhere safe. Copy the backup into the data directory as `linkgraph-v2.sqlite3`.

</details>

## Reports and limits

Click the pencil beside the case name to add a description and conclusions. PDF, DOCX, HTML and CSV use the selected language for headings and statuses. Text you enter stays in its original language. Export a CSV for a spreadsheet, a PNG for an image or GraphML to open the graph in another editor.

Select **Hide personal data** in the export window to keep only numbered nodes and their connections. Check whether the graph pattern itself could identify the case before sharing.

A case can have up to 10,000 nodes, 30,000 connections, 10,000 events and 200 custom types. Each attachment or JSON document can be up to 25 MiB. ZIP imports are limited to 256 MiB after extraction.

## Migrate from 1.0

Close the old app and copy the entire workspace, including `cases`, `evidence`, `project.json` and `link_graph.db`. Open PowerShell beside the new `LinkGraph.exe` and point it to your copy.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

The importer brings over comments and files referenced by nodes. It imports `project.json` as a separate case. Running the command again with the same path skips cases it already imported.

Version 1.0 could overwrite files that shared a name across cases. Check the attachments and read `%LOCALAPPDATA%\LinkGraph\migration.log` after the import.

## Network access

Username and email searches go to GitHub. You can set `GITHUB_TOKEN` if needed. Domain lookups use DNS. When you request page metadata, Link Graph contacts the site you specify.

The map reads boundaries and city names from [local files](static/atlas/LICENSES.txt). Review attachments and comments before sharing a case. [Privacy policy](PRIVACY.md)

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

Open [127.0.0.1:8000](http://127.0.0.1:8000) in your browser. There is no server-wide login. Keep it on the loopback interface.

[Tests and builds](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [MIT](LICENSE)

## Code signing policy

Link Graph’s author, [Liubomyr2006](https://github.com/Liubomyr2006), reviews external contributions and manually approves each signing request. The project requires MFA on both GitHub and SignPath. The [signing workflow](docs/SIGNING.md) covers only the Windows installer built on GitHub Actions.

Link Graph has applied to SignPath Foundation. The v2.0.0 release and standard 0.3.0 builds are unsigned. If approved, signed releases will include this credit.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
