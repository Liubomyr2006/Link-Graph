# Architecture

The desktop launch path uses PyWebView with WebView2 on Windows. The desktop process binds an ephemeral loopback socket before starting Uvicorn. The same FastAPI application serves the web UI and JSON API. Closing the window requests graceful shutdown.

## State

`database.Store` opens a connection per transaction and enables foreign keys. A case has a UUID, revision, timestamps and one JSON document. Every write takes a SQLite write lock, verifies the expected revision, validates the graph and its file references, and records the new snapshot in the same transaction. Restoring a previous document creates a new revision. History is retained until case deletion.

Binary files are immutable rows keyed by case ID and file ID. Two uploads with the same name can coexist. Only files referenced by the active document are previewed and exported. Removing a node leaves historical file content available to earlier revisions. A full backup contains these historical files. Case ZIP files include the current document, the timeline and references to current files. Import starts a fresh history.

`backend.legacy` reads the old case JSON files, the standalone project and corresponding SQLite comments. Only files explicitly linked to a node under the original evidence directory are copied. The old shared evidence index is never merged into a new workspace.

## UI

`static/app.js` coordinates the current document, snapshots, delayed saves and navigation. Undo and redo retain up to 50 local changes. The controller waits for pending saves before opening another case and rejects stale lookup results. Programmatic graph redraws do not save. Positions are copied back on drag and layout changes.

`static/modules/graph.js` adapts the document to Cytoscape and draws the minimap. `analysis.js` builds undirected adjacency sets, runs breadth-first search, groups connected components and compares normalized labels and types. `views.js` and `ui.js` render controls with localized labels from `static/i18n.js`.

`backend.reports` reads one case snapshot for each export. `backend.evidence` verifies checksums on ZIP import and export. `backend.providers` contains the external lookup functions. The static client has no third-party network dependencies.

## Limits

Documents are limited to 10,000 nodes, 30,000 edges and 25 MiB of serialized JSON. Individual attachments are limited to 25 MiB. ZIP import is limited to 256 MiB uncompressed including its manifest. Large graphs may require smaller subsets for readable report diagrams. Revision snapshots and backups consume disk space. This application does not provide multi-user access control or an immutable audit log.
