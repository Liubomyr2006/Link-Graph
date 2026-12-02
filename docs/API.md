# API reference

The application exposes a small JSON API for graph, evidence and case operations.

## Base URL

```text
http://127.0.0.1:8000
```

Interactive Swagger UI:

```text
http://127.0.0.1:8000/docs
```

## Search

### `POST /api/search`

Accepts a nickname, email or domain.

```json
{
  "query": "octocat"
}
```

Response shape:

```json
{
  "nodes": [],
  "edges": []
}
```

Status codes:

- `200` - graph created.
- `400` - unsupported input.
- `404` - public account not found.
- `429` - GitHub API limit exceeded.

## Expand

### `POST /api/expand`

```json
{
  "node_id": "octocat",
  "node_type": "username"
}
```

Supported node types: `username`, `domain`.

## Evidence

### `GET /api/evidence`

Returns saved evidence nodes and links.

### `POST /api/evidence`

Multipart form fields:

- `source_node_id` - required node ID.
- `relation` - optional relationship label.
- `link` - optional HTTP(S) URL.
- `folder_name` - optional folder label.
- `relative_paths` - optional JSON list of relative file paths.
- `files` - optional one or more uploaded files.

Maximum file size: 25 MB per file.

## Manual nodes and notes

### `POST /api/nodes/manual`

```json
{
  "label": "Target name",
  "type": "profile",
  "source_node_id": "username:abc123",
  "relation": "linked to"
}
```

### `POST /api/nodes/note`

```json
{
  "node_id": "username:abc123",
  "note": "Public profile requires verification."
}
```

## Projects

### `GET /api/project`

Returns the current saved project.

### `POST /api/project`

```json
{
  "nodes": [],
  "edges": [],
  "notes": {}
}
```

### `POST /api/project/import`

Multipart upload with field `file`. The JSON must contain `nodes` and `edges`.

## Cases

### `GET /api/cases`

Lists saved case names and node counts.

### `POST /api/cases`

```json
{
  "name": "Investigation name",
  "graph": {
    "nodes": [],
    "edges": [],
    "notes": {}
  }
}
```

### `GET /api/cases/{case_id}`

Loads a case.

### `PUT /api/cases/{case_id}`

Updates graph nodes, edges and notes.

### `DELETE /api/cases/{case_id}`

Deletes a case and its database comments.

### `GET /api/case-search?q=term`

Searches names and graph JSON for a term.

### `GET /api/cases/{case_id}/export`

Downloads a ZIP containing `case.json` and evidence files.

## Comments

### `POST /api/comments`

```json
{
  "case_id": "20261202-123456-abc",
  "node_id": "profile:abc",
  "text": "Important finding"
}
```

`node_id` is optional. Without it, the comment belongs to the whole case.

### `GET /api/comments?case_id={id}&node_id={node}`

Returns comments, optionally filtered by node.

## Reports

- `GET /api/report` - HTML report.
- `GET /api/report/pdf` - PDF report download.
- `GET /api/evidence/export` - evidence ZIP.

## Graph edge properties

Edges support these fields:

```json
{
  "id": "source-target-related-one",
  "source": "source-node-id",
  "target": "target-node-id",
  "label": "linked to",
  "relation": "related",
  "bidirectional": false
}
```

`relation` values:

- `related`
- `supports`
- `contradicts`
- `possible`
- `owns`
