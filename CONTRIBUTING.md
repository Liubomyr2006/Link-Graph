# Working on Link Graph

For a browser session on Windows, run `.\start.ps1 -Browser` from the repository root. Use `Start.cmd` to check the same change in WebView2. The [source setup](README.en.md#run-from-source) also covers Linux and macOS.

The app opens your usual case database by default. To work with a separate copy on Windows, point `LINK_GRAPH_HOME` at a test directory before starting the app.

```powershell
$env:LINK_GRAPH_HOME = Join-Path $env:TEMP "LinkGraph-dev"
.\start.ps1 -Browser
```

Open [127.0.0.1:8000](http://127.0.0.1:8000) and click **Open example** to create the Aurora case. Use it for screenshots and bug reports. Keep real cases, exports, credentials and `.env` out of commits.

## Tests

Run the Python tests in the virtual environment with `requirements.txt` installed. The browser test is skipped if Playwright is missing.

```bash
python -m pip install playwright
python -m playwright install chromium
python -m pytest -q
```

The graph tests use Node’s built-in test runner.

```bash
node --test tests/analysis.test.mjs
node --check static/app.js
node --check static/i18n.js
```

To test migration, use a copy of the old workspace and an empty test directory for `LINK_GRAPH_HOME`. Reusing the same database and source path skips cases you already imported.

```powershell
.\start.ps1 -Migrate "C:\Projects\Link-Graph-v1"
```

On Linux or macOS, use `python -m backend.legacy /path/to/old/workspace`.

## Windows build

Install Python 3.12 x64, WebView2 Runtime and Inno Setup 6, then run `.\build.ps1`. The script runs the tests, packages the app and opens Aurora in a temporary profile. It checks that WebView2 rendered the graph and that all seven nodes were saved.

Look in `dist` for the installer, Portable ZIP and `SHA256SUMS.txt`. Local builds are unsigned. See [installer signing](docs/SIGNING.md) for the release process.

## Pull requests

Keep each change focused. Describe what you saw and how you tested the fix. For a bug, add a test that reproduces it. For a UI change, include a screenshot. Update [the API reference](docs/API.md) if a request or response changes.
