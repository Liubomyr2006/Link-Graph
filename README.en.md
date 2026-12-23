<h1 align="center">
  <img src="static/mark.svg" width="36" height="36" alt=""> Link Graph 2.0 Desktop
</h1>

<p align="center">
  A local graph editor for open-source intelligence and source analysis
</p>

<p align="center">
  <a href="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml"><img src="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2" alt="Tests"></a>
  <a href="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml"><img src="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2" alt="Windows build"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0">Download for Windows</a></strong> ·
  <a href="#run-from-source">Run from source</a> ·
  <a href="docs/API.md">API</a> ·
  <a href="README.md">Українська</a>
</p>

**Link Graph** helps you trace connections between profiles, domains and documents. Map them in a case, attach the original sources and mark relationships that still need verification. Cases, attachments and revision history stay on your computer. You can work with your own material offline without an account.

![The Aurora demo case with seven nodes, nine connections and the graph analysis panel open](docs/images/aurora-en.png)

## Install on Windows

Both builds include Python and require **Windows 10 or 11 x64** with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

| Version 2.0.0 | How to start |
| --- | --- |
| [Installer (.exe)](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Setup-x64.exe) | Run the installer and follow the prompts. Open Link Graph from the current user’s Start menu. |
| [Portable (.zip)](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Portable-x64.zip) | Extract the entire archive and open `LinkGraph\LinkGraph.exe`. Keep the `_internal` folder next to the executable. |

> [!IMPORTANT]
> Both v2.0.0 downloads are **unsigned**. Compare the SHA-256 digest with [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/SHA256SUMS.txt) before running the file. A checksum verifies that the file matches the published build. It cannot establish the publisher’s identity.

<details>
<summary>Verify a download or troubleshoot a startup problem</summary>

Open PowerShell in your downloads folder and run the command for your file.

```powershell
Get-FileHash .\LinkGraph-2.0.0-Setup-x64.exe -Algorithm SHA256
Get-FileHash .\LinkGraph-2.0.0-Portable-x64.zip -Algorithm SHA256
```

Compare the `Hash` value with the entry for that filename. If they differ, do not run the file. Download a fresh copy from the [release page](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0).

If the window does not open, check that WebView2 is installed and look for `%LOCALAPPDATA%\LinkGraph\startup.log`.

</details>

## Try the Aurora case

The interface opens in Ukrainian by default. Choose **EN** in the top-right language menu to switch to English. German, French, Russian and Chinese are also available.

Select **Open example** on the dashboard to create a separate case called `Aurora / 01` with fictional data. Open **Graph analysis** in the right panel and try these two queries.

| Select these nodes | Choose | Expected result |
| --- | --- | --- |
| `Notes` and `Index` | **Shortest path** | Notes → Studio → Mira → Index |
| `Mira` and `aurora.example` | **Common neighbors** | Aurora and Index |

Analysis ignores arrow direction. A path shows how to get from one node to another. Select a line to inspect what that relationship means.

## Build a case

- **Map relationships.** Choose **New case**, add nodes and click **Connect**. Pick two nodes and describe the relationship with a label such as *Supports*, *Contradicts* or *Possible*.
- **Look up records.** Enter a GitHub username, public email address or domain in the left panel. Results are added to the current graph. Check matches against the original sources.
- **Document sources.** Record a source URL, note, tag, status and your own confidence estimate on a node. Hold `Shift` to select several nodes, then click **Add evidence** to link one file to all of them.
- **Check the evidence.** Verify attachment hashes with SHA-256 and preview PNG, JPEG, GIF and PDF files. The analysis panel finds duplicates and groups connected nodes. **Compare cases** matches nodes by type and normalized label.
- **Write up findings.** Select the pencil beside the case name to add conclusions, then choose **Export**. Use **Revision history** to review previous saves.

<details>
<summary>Keyboard shortcuts and autosave</summary>

| Keys | Action |
| --- | --- |
| `Ctrl+S` | Save the case |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `F` / `+` / `-` | Fit graph / zoom in / zoom out |
| `Delete` or `Backspace` | Remove selected items |
| `Esc` | Exit connection mode and clear highlights and selections |

Autosave runs 1.25 seconds after your last change. Switching cases, exporting or attaching a file saves pending edits even with autosave turned off. If a revision conflict occurs, download the recovery JSON with your local edits before reloading the window.

</details>

## Export and backup

| Goal | Format |
| --- | --- |
| Hand off a case with its files | **ZIP** includes the current graph, comments, timeline, active attachments and checksums. |
| Move a graph without file contents | **JSON** preserves positions, connections, notes, comments and conclusions. |
| Share a report | **PDF**, **DOCX** and **HTML** include the diagram and tables. Report headings are in English. |
| Use the results in another tool | Choose **CSV** for tables, **GraphML** for graph editors or **PNG** for the diagram. |
| Preserve all cases and full revision history | Choose **Back up database** on the dashboard. |

Importing JSON or a v2 ZIP creates a **new case** with its own revision history. The size limit is 25 MiB per attachment or JSON document and 256 MiB per uncompressed ZIP. A case can contain up to 10,000 nodes and 30,000 connections.

<details>
<summary>Locate the database and restore data</summary>

The installed and portable editions share a database by default. Copying just the Portable folder to another computer leaves your cases behind.

| Platform | Database file |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` |
| Linux and macOS | `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` |

Set `LINK_GRAPH_HOME` to use another data directory. On the first launch of the day with a nonempty database, the app creates a copy in the `backups` subdirectory. It keeps seven daily copies and all manual backups. Deleting a case leaves earlier backups intact.

- **One case.** Open **Revision history** and choose **Restore** beside the desired entry. This creates a new revision and keeps earlier versions.
- **Entire database.** Close all Link Graph instances. Move the current database to a safe location and copy the backup into the data directory as `linkgraph-v2.sqlite3`.

</details>

## Migrate from 1.0

Close the old application and make a copy of the entire workspace, including `cases`, `evidence`, `project.json` and `link_graph.db`. Open PowerShell in the folder containing the new `LinkGraph.exe` and supply the path to your copy.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

The importer transfers cases, comments and files referenced by nodes. It imports `project.json` as a separate case and skips previously imported paths on repeat runs. Check `%LOCALAPPDATA%\LinkGraph\migration.log` and review attachments. Version 1.0 could mix up or overwrite files across cases.

## Data and network access

Link Graph stores graphs and attachments in SQLite. The database and backups have no built-in encryption. Review files and comments before sharing an archive.

Username and email searches send the query to GitHub. Domain lookups use DNS. Requesting page metadata contacts the website you specify. The `GITHUB_TOKEN` environment variable is optional. See the [privacy policy](PRIVACY.md) for details.

## Run from source

Cytoscape.js renders the graph. FastAPI serves the local API and interface. The Windows application opens that interface with pywebview and WebView2. Browser mode is tested with Python 3.12, 3.13 and 3.14.

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

**Windows.** With Python 3.12 x64 installed, run `Start.cmd` for the desktop window or `.\start.ps1 -Browser` for browser mode. The script creates a virtual environment and installs the dependencies.

**Linux and macOS.** Run these commands from the repository root.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

In browser mode, open [127.0.0.1:8000](http://127.0.0.1:8000). The server is designed for one user and has no authentication. Keep the port local.

<details>
<summary>Tests, migration from source and Windows builds</summary>

Run these commands in the activated virtual environment with the project dependencies installed. The graph analysis tests require Node.js.

```bash
python -m pip install playwright
python -m playwright install chromium
python -m pytest -q
node --test tests/analysis.test.mjs
```

To import an old workspace, use `python -m backend.legacy /path/to/old/workspace` or `.\start.ps1 -Migrate "C:\Projects\Link-Graph-v1"` on Windows.

Building for Windows requires Python 3.12 x64, WebView2 and Inno Setup 6. The `.\build.ps1` script runs the tests, opens the demo in the packaged app and writes the installer, Portable ZIP and SHA-256 checksums to `dist`.

</details>

## Code signing policy

**The Windows installer and portable package for v2.0.0 are unsigned.** Link Graph has applied to the SignPath Foundation program. If approved, signed releases will carry the following credit.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

[Liubomyr2006](https://github.com/Liubomyr2006) is the author, reviewer of external changes and signing approver. Signing requires MFA on GitHub and SignPath, review of external contributions and manual approval of each signing request. The [signing workflow](docs/SIGNING.md) submits only the Windows installer built on GitHub Actions. It verifies the returned publisher, timestamp, product name and version.

---

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
