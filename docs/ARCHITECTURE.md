# Architecture

## Overview

Link Graph is a local-first single-process web application:

```text
Browser/Cytoscape.js
        |
        | HTTP / multipart
        v
FastAPI application
        |
        +--> GitHub public API
        +--> DNS resolver
        +--> SQLite database
        +--> Local JSON files
        +--> Evidence file storage
```

## Backend

`app.py` owns route handling, Pydantic models and public OSINT integrations.

`database.py` initializes and opens `link_graph.db`.

SQLite stores:

- case metadata,
- graph JSON,
- notes JSON,
- comments.

JSON files remain a human-readable backup/export mechanism:

- `project.json`,
- `cases/*.json`,
- `evidence/index.json`.

## Frontend

The frontend is framework-free vanilla JavaScript:

- `static/app.js` owns Cytoscape graph state and UI actions.
- `static/i18n.js` owns translations.
- `static/styles.css` owns dark/light themes and layout.
- `static/cytoscape.min.js` is served locally.

No frontend package build step is required.

## Graph model

A graph consists of nodes and directed edges.

Node types include:

- `input`
- `username`
- `email`
- `domain`
- `dns`
- `profile`
- `repository`
- `link`
- `file`
- `folder`
- `image`

Edge types include:

- `related`
- `supports`
- `contradicts`
- `possible`
- `owns`

Edges may be bidirectional and carry a custom label.

## Evidence storage

Uploaded files are sanitized and stored below `evidence/`. Browser-facing paths are generated from the local static evidence mount.

Evidence ZIPs include the evidence index and files. Case ZIPs include `case.json` and evidence data.

## Persistence flow

For an active case:

1. Frontend graph changes are collected as JSON.
2. The frontend sends `PUT /api/cases/{case_id}` after autosave debounce.
3. FastAPI updates the case JSON file.
4. FastAPI synchronizes the SQLite record.
5. Comments are written directly to SQLite.

For an active case, do not treat `project.json` as the source of truth.

## Search

GitHub and DNS search use public unauthenticated endpoints unless `GITHUB_TOKEN` is present.

GitHub API failures are surfaced to the browser as HTTP 429 or 404 responses.

DNS lookups are bounded to A, AAAA, CNAME, MX, NS and TXT records.

## Security boundaries

- File names are sanitized.
- Links are restricted to HTTP(S).
- Upload size is capped at 25 MB per file.
- No remote secrets or credentials are written to the repository.
- SQLite and case storage stay on the local machine.
