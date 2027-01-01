# Architecture

The desktop launch path uses PyWebView with WebView2 on Windows. The desktop process binds an ephemeral loopback socket before starting Uvicorn. The same FastAPI application serves the web UI and JSON API. Closing the window requests graceful shutdown.

## State

`database.Store` opens a connection per transaction and enables foreign keys. A case has a UUID, revision, timestamps and one JSON document. Every write takes a SQLite write lock, verifies the expected revision, validates the graph and its file references, and records the new snapshot in the same transaction. Restoring a previous document creates a new revision. History is retained until case deletion.

Binary files are immutable rows keyed by case ID and file ID. Two uploads with the same name can coexist. Only files referenced by the active document are previewed and exported. Removing a node leaves historical file content available to earlier revisions. A full backup contains these historical files. Case ZIP files include the current document, the timeline and references to current files. Import starts a fresh history.

`backend.legacy` reads the old case JSON files, the standalone project and corresponding SQLite comments. Only files explicitly linked to a node under the original evidence directory are copied. The old shared evidence index is never merged into a new workspace.

## Case encryption

A row in `protection` identifies an encrypted case. Version 1 derives a 256-bit key using Argon2id with a random 16-byte salt, 64 MiB of memory, three iterations and four lanes. `backend.vault` uses AES-GCM with an independent 12-byte nonce for each record. Authenticated data binds the record to the case, purpose and revision or attachment ID. A separate encrypted check value verifies the password. Conversion runs in one transaction covering the current document, all revisions, file metadata and file bytes, including historical attachments.

The client keeps a per-case session token in memory and sends it in a request header. The server holds keys in process memory until lock, expiry or shutdown. The client locks after 15 idle minutes. Active clients refresh the 30-minute server timeout. Database backups copy the stored representation. Decrypted exports and copies made before conversion require separate protection. See [Privacy](../PRIVACY.md).

Password rotation checks the old password and revision, re-encrypts all current and historical records with a fresh salt and invalidates prior sessions. The transaction rolls back on any authentication or integrity error.

`backend.archives` wraps either a case ZIP or a complete SQLite snapshot. Version 1 uses a format marker, 16-byte random salt, 12-byte random nonce and AES-GCM ciphertext with tag. The marker is authenticated as hex text. Key derivation uses the case encryption parameters. Import verifies the archive before writing anything. A .lgcase copy is encrypted on creation. A .lgbackup download preserves all per-case protection under an additional password. The 256 MiB limit applies before encryption and to extracted case contents.

## UI

`static/app.js` coordinates the current document, snapshots, delayed saves and navigation. Undo and redo retain up to 50 local changes. The controller waits for pending saves before opening another case and rejects stale lookup results. Programmatic graph redraws do not save. Positions are copied back on drag and layout changes.

`static/modules/graph.js` adapts the document to Cytoscape and draws the minimap. `analysis.js` builds undirected adjacency sets, runs breadth-first search, groups connected components and compares normalized labels and types. `views.js` and `ui.js` render controls with localized labels from `static/i18n.js`.

`backend.reports` reads one case snapshot for each export. `backend.evidence` verifies checksums on ZIP import and export. `backend.providers` contains the external lookup functions. The static client has no third-party network dependencies.

`explorer.js` displays a read-only Cytoscape view or an offline Leaflet map using one shared event cursor. `chronology.js` computes active connections from starts and ends, and unwraps longitude near the date line. `atlas.js` uses [local country polygons and city data](../static/atlas/LICENSES.txt). `entities.js` builds controls for case-specific node and connection types.

`network.js` uses the timeline’s active edges. It ranks the undirected graph with PageRank, estimates communities with the local moving phase of Louvain and finds articulation points and an independent cycle basis with an iterative DFS. Parallel connections count as one adjacency. Simple paths use a depth bound, reverse distances for pruning and a resumable generator. Only path search optionally respects direction. Results are hypotheses about graph structure and do not establish factual affiliations.

## Limits

Documents are limited to 10,000 nodes, 30,000 edges, 10,000 events, 200 type definitions and 25 MiB of serialized JSON. Individual attachments are limited to 25 MiB. ZIP import is limited to 256 MiB uncompressed including its manifest. Large graphs may require smaller subsets for readable report diagrams. Revision snapshots and backups consume disk space. This application does not provide multi-user access control or an immutable audit log.
