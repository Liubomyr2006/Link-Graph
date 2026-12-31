# Link Graph API 0.3.0

Start with `python -m uvicorn app:app --host 127.0.0.1`. See `/docs` and `/openapi.json` for model schemas. The Windows application selects a free loopback port. Use the same origin. There are no user accounts.

## Case lifecycle

Create a case with `POST /api/cases` and a JSON object such as `{"name":"Review","description":"December"}`. The response includes `id`, `rev`, `created`, `updated`, `document`, `files`, `protected` and `timeline`. The document contains `name`, `description`, `conclusions`, `nodes`, `edges`, `notes`, `comments`, `events`, `types` and `hypotheses`. Use the returned document as the starting point for the next update.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/cases?q=term` | Search summaries, newest first |
| POST | `/api/cases/{id}/protect` | Encrypt an existing case with `rev` and `password` |
| POST | `/api/cases/{id}/unlock` | Open with `password` and receive a session |
| POST | `/api/cases/{id}/touch` | Refresh the active session |
| POST | `/api/cases/{id}/lock` | Revoke the current session |
| GET | `/api/cases/{id}` | Read the entire current case |
| PUT | `/api/cases/{id}` | Send `rev`, the complete `document` and an optional `action` |
| DELETE | `/api/cases/{id}?rev=3` | Delete the case, its history and files |
| POST | `/api/cases/{id}/restore/{old}` | Append a copy of an earlier document with body `{"rev":3}` |
| POST | `/api/cases/{id}/files` | Multipart `rev`, repeated `files`, optional repeated `targets` node IDs, `source` and `folder` |
| GET | `/api/cases/{id}/files/{fid}` | Download, or use `?preview=true` for images/PDF or `?verify=true` for integrity |
| GET | `/api/cases/{id}/export/{fmt}?rev=3` | Export zip, json, png, pdf, docx, html, csv or graphml |
| POST | `/api/import` | Multipart `file` with JSON, ZIP or .lgcase. Include `password` for .lgcase |
| POST | `/api/cases/{id}/password` | Rotate with `rev`, `current_password`, `password`. Replace the current session with the returned one |
| POST | `/api/cases/{id}/export/lgcase` | Send `rev` and the archive `password` to download an encrypted snapshot |
| POST | `/api/backup/encrypted` | Send `password` for a .lgbackup snapshot of the entire database |
| POST | `/api/backup/unpack` | Multipart `file` and `password` return the SQLite snapshot without replacing the live database |
| POST | `/api/backup` | Create a full SQLite backup and return its local path |
| GET, PUT | `/api/settings` | Read or replace interface preferences |

### Protected cases

Set `password` (10 to 512 characters) on creation or call `protect` on an existing case. Creation with a password, protection and unlock return a `session` in the response. Send this value in `X-Case-Session` on subsequent requests for that case, including files, exports, touch and lock. Do not persist the token or put it in a URL. An incorrect password returns 403. Missing or expired sessions return 423. Case listings omit protected names, descriptions and counts. Database backup retains encryption. Use `.lgcase` to move one case under an archive password. The copy starts a new revision history and keeps that password. ZIP and JSON remain plaintext. On report exports set `redact=true` to rebuild from topology alone. JSON and ZIP reject this option.

### Profiles and hypotheses

Every node accepts an optional `profile`. Its `full_name` and `photo` are strings. The photo is a JPEG data URL. Aliases, contacts, organizations, places and sources are arrays of strings. `organization_ids` and `documents` refer to other nodes. Each hypothesis has an `id`, a `title`, a manual `status` (open, confirmed, rejected or paused), an optional `note` and a list of `facts`. A fact carries a `verdict` (supports, contradicts or pending), `text`, and optional `node_id` and `event_id`. File links use the attachment node ID.

### Events and types

The top-level `timeline` lists saved revisions. A separate `document.events` array holds dated occurrences. Each has an `id`, `title`, UTC `at` in `YYYY-MM-DDTHH:mm` format and optional `note`, `place`, paired `lat` and `lon`, participant node IDs in `nodes`, and edge IDs in `starts` or `ends`. The client preserves insertion order for equal timestamps. A connection is initially active unless its first change is a start.

Define a type in `document.types` with an ID such as `custom:station`, a `kind` of `node` or `edge`, a `name`, a supported `icon`, a hex `color` and up to 24 unique names in `fields`. Use the ID as a node's `type` or an edge's `relation`. Store field values as strings in `properties`.

### Example update for a new case at revision 1

```json
{
  "rev": 1,
  "action": "add",
  "document": {
    "name": "Review",
    "description": "December",
    "conclusions": "",
    "nodes": [{"id":"n1","type":"input","label":"Example","position":{"x":10,"y":50},"data":{"confidence":70}}],
    "edges": [],
    "events": [{"id":"e1","title":"Meeting","at":"2026-03-04T08:30","nodes":["n1"],"place":"Bonn","lat":50.735,"lon":7.102}],
    "notes": {"n1":"Review later"},
    "comments": [{"node_id":"n1","text":"Added source","created":"2026-12-01T10:00:00Z"}]
  }
}
```

IDs are unique across nodes and edges. An edge needs `id`, `source`, `target` and `label`. Built-in relations are `related`, `supports`, `contradicts`, `possible` and `owns`. `bidirectional` defaults to false. Self-loops, unknown endpoints and foreign file IDs are rejected.

On HTTP 409, check `detail`. A conflict requires reading the latest revision and reconciling local changes. An integrity error means a record failed authentication or an attachment checksum did not match. HTTP 413 indicates a size limit and 422 indicates invalid input.

## Lookup

- `POST /api/search` accepts `{"query":"example.com"}`.
- `POST /api/expand` accepts `{"node_id":"example.com","node_type":"domain"}`. Use the domain or username value in `node_id`.
- `POST /api/link-meta` accepts `{"url":"https://example.com/"}`. Only direct public HTTP(S) pages on default ports are supported.

Lookup responses never write to a case. The client merges results before saving. Version 1 global project, evidence and report URLs were removed.

## Investigation

Use the same case session header and revision as for editing a case. All paths below start with /api/cases/{cid}. For an encrypted case a missing or expired session returns 423.

| Method | Path | Input |
| --- | --- | --- |
| POST | /lab/statement | Multipart rev, file and optional plugins JSON array. Returns valid rows and invalid row numbers. |
| POST | /lab/scan | JSON rev, nodes (up to 20 attachment node IDs), offset in minutes and optional plugins array. |
| GET | /lab/matches | rev |
| GET | /lab/finance | rev, optional start, end and currency |
| GET | /lab/corporate | rev, at (YYYY-MM-DD) and optional root node ID |
| GET | /lab/conflicts | rev and optional speed in km/h |
| GET | /audit | optional offset. Verifies the log and returns up to 100 newest entries from that offset. |

Analysis requests return previews. Persist reviewed changes with the case PUT and its original rev. The document includes transfers, roles, claims, scans and dismissed pairs. See [field definitions](../backend/records.py) and the [investigation guide](INVESTIGATION.md).
