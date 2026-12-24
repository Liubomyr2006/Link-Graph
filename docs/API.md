# Link Graph API 2.0

Start with `python -m uvicorn app:app --host 127.0.0.1`. See `/docs` and `/openapi.json` for model schemas. The Windows application selects a free loopback port. Use the same origin. There are no user accounts.

## Case lifecycle

Create a case with `POST /api/cases` and a JSON object such as `{"name":"Review","description":"December"}`. The response includes `id`, `rev`, `created`, `updated`, `document`, `files` and `timeline`. The document contains `name`, `description`, `conclusions`, `nodes`, `edges`, `notes` and `comments`. Use the returned document as the starting point for the next update.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/cases?q=term` | Search summaries, newest first |
| GET | `/api/cases/{id}` | Read the entire current case |
| PUT | `/api/cases/{id}` | Send `rev`, the complete `document` and an optional `action` |
| DELETE | `/api/cases/{id}?rev=3` | Delete the case, its history and files |
| POST | `/api/cases/{id}/restore/{old}` | Append a copy of an earlier document with body `{"rev":3}` |
| POST | `/api/cases/{id}/files` | Multipart `rev`, repeated `files`, optional repeated `targets` node IDs, `source` and `folder` |
| GET | `/api/cases/{id}/files/{fid}` | Download, or use `?preview=true` for images/PDF or `?verify=true` for integrity |
| GET | `/api/cases/{id}/export/{fmt}?rev=3` | Export zip, json, png, pdf, docx, html, csv or graphml |
| POST | `/api/import` | Multipart `file` containing graph JSON or a v2 ZIP. Creates a new case |
| POST | `/api/backup` | Create a full SQLite backup and return its local path |
| GET, PUT | `/api/settings` | Read or replace interface preferences |

Example update for a new case at revision 1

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
    "notes": {"n1":"Review later"},
    "comments": [{"node_id":"n1","text":"Added source","created":"2026-12-01T10:00:00Z"}]
  }
}
```

IDs are unique across nodes and edges. An edge needs `id`, `source`, `target` and `label`. The optional relation is one of `related`, `supports`, `contradicts`, `possible` and `owns`. `bidirectional` defaults to false. Self-loops, unknown endpoints and foreign file IDs are rejected.

On HTTP 409, check `detail`. A conflict requires reading the latest revision and reconciling local changes. An integrity error means the saved attachment checksum failed. HTTP 413 indicates a size limit and 422 indicates invalid input.

## Lookup

- `POST /api/search` accepts `{"query":"example.com"}`.
- `POST /api/expand` accepts `{"node_id":"example.com","node_type":"domain"}`. Use the domain or username value in `node_id`.
- `POST /api/link-meta` accepts `{"url":"https://example.com/"}`. Only direct public HTTP(S) pages on default ports are supported.

Lookup responses never write to a case. The client merges results before saving. Version 1 global project, evidence and report URLs were removed.
