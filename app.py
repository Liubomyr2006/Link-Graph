import hashlib
import json
import os
import re
import zipfile
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from urllib.parse import urlparse
from typing import Literal

import dns.exception
import dns.resolver
import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from database import connect


app = FastAPI(title="Link Graph", version="0.1.0")
BASE_DIR = Path(__file__).resolve().parent
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
EVIDENCE_DIR = BASE_DIR / "evidence"
EVIDENCE_FILE = EVIDENCE_DIR / "index.json"
PROJECT_FILE = BASE_DIR / "project.json"
CASES_DIR = BASE_DIR / "cases"
CASES_DIR.mkdir(parents=True, exist_ok=True)
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/evidence", StaticFiles(directory=EVIDENCE_DIR), name="evidence")


class GraphNode(BaseModel):
    id: str
    label: str
    type: Literal[
        "input", "username", "email", "domain", "profile", "repository", "dns",
        "link", "file", "folder", "image",
    ]
    data: dict = Field(default_factory=dict)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    label: str
    relation: Literal["related", "supports", "contradicts", "possible", "owns"] = "related"
    bidirectional: bool = False


class Graph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class SearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=300)


class ExpandRequest(BaseModel):
    node_id: str
    node_type: str


class LinkMetadataRequest(BaseModel):
    url: str


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DOMAIN_RE = re.compile(
    r"^(?=.{1,253}\.?$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}\.?$"
)
GITHUB_API = "https://api.github.com"


def safe_name(value: str) -> str:
    value = Path(value).name
    return re.sub(r"[^\w.\u0400-\u04FF-]", "_", value).strip("._") or "file"


def load_evidence() -> dict:
    if not EVIDENCE_FILE.exists():
        return {"nodes": [], "edges": []}
    try:
        return json.loads(EVIDENCE_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {"nodes": [], "edges": []}


def save_evidence(nodes: list[dict], edges: list[dict]) -> None:
    EVIDENCE_FILE.write_text(
        json.dumps({"nodes": nodes, "edges": edges}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


evidence_state = load_evidence()


def load_project() -> dict:
    if not PROJECT_FILE.exists():
        return {"nodes": [], "edges": [], "notes": {}}
    try:
        data = json.loads(PROJECT_FILE.read_text(encoding="utf-8"))
        data.setdefault("nodes", [])
        data.setdefault("edges", [])
        data.setdefault("notes", {})
        return data
    except (json.JSONDecodeError, OSError):
        return {"nodes": [], "edges": [], "notes": {}}


project_state = load_project()


def make_node_id(prefix: str, value: str) -> str:
    digest = hashlib.sha1(value.lower().encode("utf-8")).hexdigest()[:12]
    return f"{prefix}:{digest}"


def classify(query: str) -> Literal["email", "domain", "username"]:
    value = query.strip()
    if EMAIL_RE.fullmatch(value):
        return "email"
    if DOMAIN_RE.fullmatch(value):
        return "domain"
    if re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})", value):
        return "username"
    raise HTTPException(status_code=400, detail="Введіть нікнейм, email або домен")


def build_graph(root_label: str, root_type: str, values: list[tuple[str, str, str]]) -> Graph:
    root_id = make_node_id(root_type, root_label)
    nodes = [GraphNode(id=root_id, label=root_label, type=root_type, data={"query": root_label})]
    edges: list[GraphEdge] = []

    for kind, label, relation in values:
        child_id = make_node_id(kind, label)
        nodes.append(GraphNode(id=child_id, label=label, type=kind, data={"value": label}))
        edges.append(GraphEdge(id=f"{root_id}-{child_id}", source=root_id, target=child_id, label=relation))

    unique_nodes = {item.id: item for item in nodes}
    return Graph(nodes=list(unique_nodes.values()), edges=edges)


def github_headers() -> dict[str, str]:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "link-graph-local"}
    token = os.getenv("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


async def github_user(username: str) -> list[tuple[str, str, str]]:
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        response = await client.get(f"{GITHUB_API}/users/{username}", headers=github_headers())

    if response.status_code == 404:
        raise HTTPException(status_code=404, detail="GitHub-користувача не знайдено")
    if response.status_code == 403:
        raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
    response.raise_for_status()
    user = response.json()

    values: list[tuple[str, str, str]] = []
    if user.get("html_url"):
        values.append(("profile", user["html_url"], "GitHub profile"))
    if user.get("email"):
        values.append(("email", user["email"], "public email"))
    if user.get("blog"):
        website = user["blog"].strip()
        if not re.match(r"^https?://", website):
            website = f"https://{website}"
        domain = re.sub(r"^https?://", "", website).split("/")[0].lower()
        values.append(("domain", domain, "website"))
    if user.get("company"):
        values.append(("profile", user["company"], "company"))
    if user.get("name"):
        values.append(("profile", user["name"], "display name"))
    return values


async def github_repositories(username: str) -> list[tuple[str, str, str]]:
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        response = await client.get(
            f"{GITHUB_API}/users/{username}/repos",
            params={"per_page": 15, "sort": "updated"},
            headers=github_headers(),
        )
    if response.status_code == 403:
        raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
    response.raise_for_status()
    repos = response.json()
    return [("repository", repo["html_url"], "owns repository") for repo in repos if repo.get("html_url")]


async def dns_records(domain: str) -> list[tuple[str, str, str]]:
    resolver = dns.resolver.Resolver()
    resolver.timeout = 3
    resolver.lifetime = 5
    values: list[tuple[str, str, str]] = []
    for record_type in ("A", "AAAA", "CNAME", "MX", "NS", "TXT"):
        try:
            answers = resolver.resolve(domain, record_type)
            for answer in answers:
                values.append(("dns", str(answer).strip('"'), record_type))
        except (
            dns.resolver.NXDOMAIN,
            dns.resolver.NoAnswer,
            dns.resolver.NoNameservers,
            dns.exception.Timeout,
        ):
            continue
    return values


@app.get("/", include_in_schema=False)
async def index() -> FileResponse:
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.post("/api/search", response_model=Graph)
async def search(request: SearchRequest) -> Graph:
    query = request.query.strip()
    kind = classify(query)

    if kind == "username":
        values = await github_user(query)
        values.extend(await github_repositories(query))
        return build_graph(query, "username", values)

    if kind == "email":
        async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
            response = await client.get(
                f"{GITHUB_API}/search/users",
                params={"q": f"{query} in:email"},
                headers=github_headers(),
            )
        if response.status_code == 403:
            raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
        response.raise_for_status()
        values = [
            ("profile", profile["html_url"], "possible GitHub account")
            for profile in response.json().get("items", [])
        ]
        values.append(("email", query, "searched email"))
        return build_graph(query, "email", values)

    return build_graph(query, "domain", await dns_records(query))


@app.get("/api/evidence", response_model=Graph)
async def get_evidence() -> Graph:
    return Graph.model_validate(evidence_state)


@app.post("/api/evidence", response_model=Graph)
async def add_evidence(
    source_node_id: str = Form(...),
    relation: str = Form("evidence"),
    link: str = Form(""),
    folder_name: str = Form(""),
    relative_paths: str = Form(""),
    files: list[UploadFile] = File(default=[]),
) -> Graph:
    nodes = {node["id"]: node for node in evidence_state["nodes"]}
    edges = {edge["id"]: edge for edge in evidence_state["edges"]}

    link = link.strip()
    if link:
        parsed = urlparse(link)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise HTTPException(status_code=400, detail="Посилання має починатися з http:// або https://")
        evidence_id = make_node_id("link", link)
        nodes[evidence_id] = {
            "id": evidence_id,
            "label": link,
            "type": "link",
            "data": {"url": link},
        }
        edge_id = f"{source_node_id}-{evidence_id}"
        edges[edge_id] = {
            "id": edge_id,
            "source": source_node_id,
            "target": evidence_id,
            "label": relation,
        }

    try:
        paths = json.loads(relative_paths) if relative_paths else []
    except json.JSONDecodeError:
        paths = []

    folder_id: str | None = None
    if folder_name.strip():
        folder_label = safe_name(folder_name.strip())
        folder_id = make_node_id("folder", folder_label)
        nodes[folder_id] = {
            "id": folder_id,
            "label": folder_label,
            "type": "folder",
            "data": {"folder": True},
        }
        edge_id = f"{source_node_id}-{folder_id}"
        edges[edge_id] = {
            "id": edge_id,
            "source": source_node_id,
            "target": folder_id,
            "label": relation,
        }

    for index, upload in enumerate(files):
        content = await upload.read()
        if len(content) > 25 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"Файл {upload.filename} перевищує 25 МБ")

        relative = paths[index] if index < len(paths) else (upload.filename or "file")
        clean_parts = [safe_name(part) for part in relative.replace("\\", "/").split("/") if part not in ("", ".", "..")]
        if not clean_parts:
            clean_parts = [safe_name(upload.filename or "file")]
        relative_name = "/".join(clean_parts)
        digest = hashlib.sha1(relative_name.encode("utf-8")).hexdigest()[:12]
        storage_dir = EVIDENCE_DIR / digest
        storage_dir.mkdir(parents=True, exist_ok=True)
        storage_path = storage_dir / clean_parts[-1]
        storage_path.write_bytes(content)

        is_image = (upload.content_type or "").startswith("image/")
        kind = "image" if is_image else "file"
        evidence_id = make_node_id(kind, relative_name)
        public_path = f"/evidence/{digest}/{clean_parts[-1]}"
        nodes[evidence_id] = {
            "id": evidence_id,
            "label": clean_parts[-1],
            "type": kind,
            "data": {
                "path": public_path,
                "filename": relative_name,
                "content_type": upload.content_type or "application/octet-stream",
                "folder": folder_id,
            },
        }
        parent_id = folder_id or source_node_id
        edge_id = f"{parent_id}-{evidence_id}"
        edges[edge_id] = {
            "id": edge_id,
            "source": parent_id,
            "target": evidence_id,
            "label": "contains" if folder_id else relation,
        }

    evidence_state["nodes"] = list(nodes.values())
    evidence_state["edges"] = list(edges.values())
    save_evidence(evidence_state["nodes"], evidence_state["edges"])
    return Graph.model_validate(evidence_state)


class ManualNodeRequest(BaseModel):
    label: str = Field(min_length=1, max_length=300)
    type: Literal["input", "username", "email", "domain", "profile", "repository", "dns", "link", "file", "folder", "image"] = "input"
    source_node_id: str | None = None
    relation: str = "зв'язок"


class NoteRequest(BaseModel):
    node_id: str
    note: str = Field(max_length=10000)


@app.get("/api/project")
async def get_project() -> dict:
    return project_state


@app.post("/api/project")
async def save_project(graph: dict) -> dict:
    nodes = graph.get("nodes", [])
    edges = graph.get("edges", [])
    notes = graph.get("notes", project_state.get("notes", {}))
    project_state.update({"nodes": nodes, "edges": edges, "notes": notes})
    PROJECT_FILE.write_text(
        json.dumps(project_state, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return project_state


@app.get("/api/cases")
async def list_cases() -> list[dict]:
    cases = []
    for path in sorted(CASES_DIR.glob("*.json"), key=lambda item: item.stat().st_mtime, reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        case_id = path.stem
        with connect() as connection:
            connection.execute(
                """
                INSERT INTO cases(id,name,nodes_json,edges_json,notes_json,created_at,updated_at)
                VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET
                    name=excluded.name,
                    nodes_json=excluded.nodes_json,
                    edges_json=excluded.edges_json,
                    notes_json=excluded.notes_json,
                    updated_at=excluded.updated_at
                """,
                (
                    case_id,
                    data.get("name", case_id),
                    json.dumps(data.get("nodes", []), ensure_ascii=False),
                    json.dumps(data.get("edges", []), ensure_ascii=False),
                    json.dumps(data.get("notes", {}), ensure_ascii=False),
                    data.get("updated_at", datetime.now(timezone.utc).isoformat()),
                    data.get("updated_at", datetime.now(timezone.utc).isoformat()),
                ),
            )
        cases.append({
            "id": path.stem,
            "name": data.get("name", path.stem),
            "updated_at": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(),
            "node_count": len(data.get("nodes", [])),
        })
    return cases


class CaseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    graph: dict


class CommentRequest(BaseModel):
    case_id: str
    node_id: str | None = None
    text: str = Field(min_length=1, max_length=5000)


@app.post("/api/cases")
async def save_case(request: CaseRequest) -> dict:
    name = safe_name(request.name)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    case_id = f"{timestamp}-{make_node_id('case', name)[5:]}"
    case_path = CASES_DIR / f"{case_id}.json"
    case_data = {
        "name": request.name.strip(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "nodes": request.graph.get("nodes", []),
        "edges": request.graph.get("edges", []),
        "notes": request.graph.get("notes", {}),
    }
    case_path.write_text(json.dumps(case_data, ensure_ascii=False, indent=2), encoding="utf-8")
    with connect() as connection:
        connection.execute(
            "INSERT INTO cases(id,name,nodes_json,edges_json,notes_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
            (
                case_id,
                case_data["name"],
                json.dumps(case_data["nodes"], ensure_ascii=False),
                json.dumps(case_data["edges"], ensure_ascii=False),
                json.dumps(case_data["notes"], ensure_ascii=False),
                case_data["updated_at"],
                case_data["updated_at"],
            ),
        )
    project_state.update({
        "nodes": case_data["nodes"],
        "edges": case_data["edges"],
        "notes": case_data["notes"],
    })
    PROJECT_FILE.write_text(json.dumps(project_state, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"id": case_id, "name": case_data["name"], "node_count": len(case_data["nodes"])}


@app.get("/api/cases/{case_id}")
async def get_case(case_id: str) -> dict:
    case_path = CASES_DIR / f"{safe_name(case_id)}.json"
    if not case_path.exists():
        raise HTTPException(status_code=404, detail="Розслідування не знайдено")
    return json.loads(case_path.read_text(encoding="utf-8"))


@app.put("/api/cases/{case_id}")
async def update_case(case_id: str, graph: dict) -> dict:
    case_path = CASES_DIR / f"{safe_name(case_id)}.json"
    if not case_path.exists():
        raise HTTPException(status_code=404, detail="Розслідування не знайдено")
    data = json.loads(case_path.read_text(encoding="utf-8"))
    data.update({
        "nodes": graph.get("nodes", []),
        "edges": graph.get("edges", []),
        "notes": graph.get("notes", {}),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    case_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    with connect() as connection:
        connection.execute(
            "UPDATE cases SET name=?,nodes_json=?,edges_json=?,notes_json=?,updated_at=? WHERE id=?",
            (
                data["name"],
                json.dumps(data["nodes"], ensure_ascii=False),
                json.dumps(data["edges"], ensure_ascii=False),
                json.dumps(data["notes"], ensure_ascii=False),
                data["updated_at"],
                case_id,
            ),
        )
    return {"id": case_id, "name": data["name"], "node_count": len(data["nodes"])}


@app.delete("/api/cases/{case_id}")
async def delete_case(case_id: str) -> dict:
    case_path = CASES_DIR / f"{safe_name(case_id)}.json"
    if not case_path.exists():
        raise HTTPException(status_code=404, detail="Розслідування не знайдено")
    case_path.unlink()
    with connect() as connection:
        connection.execute("DELETE FROM comments WHERE case_id=?", (case_id,))
        connection.execute("DELETE FROM cases WHERE id=?", (case_id,))
    return {"deleted": case_id}


@app.get("/api/case-search")
async def search_cases(q: str = "", limit: int = 50) -> list[dict]:
    query = q.strip()
    with connect() as connection:
        if query:
            pattern = f"%{query}%"
            rows = connection.execute(
                """
                SELECT id,name,nodes_json,edges_json,notes_json,updated_at
                FROM cases
                WHERE name LIKE ? OR nodes_json LIKE ? OR edges_json LIKE ? OR notes_json LIKE ?
                ORDER BY updated_at DESC
                LIMIT ?
                """,
                (pattern, pattern, pattern, pattern, max(1, min(limit, 200))),
            ).fetchall()
        else:
            rows = connection.execute(
                "SELECT id,name,nodes_json,edges_json,notes_json,updated_at FROM cases ORDER BY updated_at DESC LIMIT ?",
                (max(1, min(limit, 200)),),
            ).fetchall()
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "node_count": len(json.loads(row["nodes_json"])),
            "updated_at": row["updated_at"],
        }
        for row in rows
    ]


@app.post("/api/comments")
async def add_comment(request: CommentRequest) -> dict:
    with connect() as connection:
        case = connection.execute("SELECT id FROM cases WHERE id=?", (request.case_id,)).fetchone()
        if not case:
            raise HTTPException(status_code=404, detail="Розслідування не знайдено")
        cursor = connection.execute(
            "INSERT INTO comments(case_id,node_id,text,created_at) VALUES(?,?,?,?)",
            (
                request.case_id,
                request.node_id,
                request.text.strip(),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        row = connection.execute("SELECT * FROM comments WHERE id=?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@app.get("/api/comments")
async def list_comments(case_id: str, node_id: str | None = None) -> list[dict]:
    with connect() as connection:
        if node_id:
            rows = connection.execute(
                "SELECT * FROM comments WHERE case_id=? AND node_id=? ORDER BY created_at DESC",
                (case_id, node_id),
            ).fetchall()
        else:
            rows = connection.execute(
                "SELECT * FROM comments WHERE case_id=? ORDER BY created_at DESC",
                (case_id,),
            ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/cases/{case_id}/export")
async def export_case(case_id: str) -> StreamingResponse:
    case_path = CASES_DIR / f"{safe_name(case_id)}.json"
    if not case_path.exists():
        raise HTTPException(status_code=404, detail="Розслідування не знайдено")
    output = BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.write(case_path, "case.json")
        if EVIDENCE_FILE.exists():
            archive.write(EVIDENCE_FILE, "evidence/index.json")
        for path in EVIDENCE_DIR.rglob("*"):
            if path.is_file() and path != EVIDENCE_FILE:
                archive.write(path, f"evidence/{path.relative_to(EVIDENCE_DIR).as_posix()}")
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{safe_name(case_id)}.zip"'},
    )


@app.post("/api/project/import")
async def import_project(file: UploadFile = File(...)) -> dict:
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Файл JSON перевищує 25 МБ")
    try:
        data = json.loads(content.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(status_code=400, detail="Потрібен JSON-файл у форматі проєкту")
    nodes = data.get("nodes")
    edges = data.get("edges")
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise HTTPException(status_code=400, detail="JSON не містить масиви nodes та edges")
    project_state.update({
        "nodes": nodes,
        "edges": edges,
        "notes": data.get("notes", {}),
    })
    PROJECT_FILE.write_text(json.dumps(project_state, ensure_ascii=False, indent=2), encoding="utf-8")
    return project_state


@app.get("/api/report")
async def html_report() -> StreamingResponse:
    import html

    nodes = project_state.get("nodes", [])
    edges = project_state.get("edges", [])
    notes = project_state.get("notes", {})
    node_rows = "".join(
        "<tr>"
        f"<td>{html.escape(str(node.get('type', '')))}</td>"
        f"<td>{html.escape(str(node.get('label', '')))}</td>"
        f"<td>{html.escape(str(notes.get(node.get('id', ''), '')))}</td>"
        "</tr>"
        for node in nodes
    )
    edge_rows = "".join(
        "<tr>"
        f"<td>{html.escape(str(edge.get('source', '')))}</td>"
        f"<td>{html.escape(str(edge.get('label', '')))}</td>"
        f"<td>{html.escape(str(edge.get('target', '')))}</td>"
        "</tr>"
        for edge in edges
    )
    report = f"""<!doctype html><html lang="uk"><head><meta charset="utf-8">
<title>Link Graph Report</title><style>
body{{font-family:Arial,sans-serif;margin:40px;color:#1f2937}}
table{{border-collapse:collapse;width:100%;margin:20px 0}}
th,td{{border:1px solid #d1d5db;padding:8px;text-align:left}}
th{{background:#f3f4f6}}
</style></head><body><h1>Link Graph — звіт</h1>
<p>Вузлів: {len(nodes)} · Зв'язків: {len(edges)}</p>
<h2>Вузли</h2><table><tr><th>Тип</th><th>Значення</th><th>Нотатка</th></tr>{node_rows}</table>
<h2>Зв'язки</h2><table><tr><th>Джерело</th><th>Тип</th><th>Ціль</th></tr>{edge_rows}</table>
</body></html>"""
    return StreamingResponse(
        iter([report.encode("utf-8")]),
        media_type="text/html",
        headers={"Content-Disposition": 'inline; filename="link-graph-report.html"'},
    )


@app.get("/api/report/pdf")
async def pdf_report() -> StreamingResponse:
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    except ImportError as error:
        raise HTTPException(status_code=500, detail=f"PDF dependencies not installed: {error}")

    font_name = "Helvetica"
    font_candidates = [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for font_path in font_candidates:
        if Path(font_path).exists():
            pdfmetrics.registerFont(TTFont("LinkGraphFont", font_path))
            font_name = "LinkGraphFont"
            break

    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=A4)
    styles = getSampleStyleSheet()
    for style in styles.byName.values():
        style.fontName = font_name

    nodes = project_state.get("nodes", [])
    edges = project_state.get("edges", [])
    notes = project_state.get("notes", {})
    story = [
        Paragraph("Link Graph - Report", styles["Title"]),
        Paragraph(f"Nodes: {len(nodes)}  Connections: {len(edges)}", styles["Normal"]),
        Spacer(1, 12),
        Paragraph("Nodes", styles["Heading2"]),
    ]
    node_table = [["Type", "Value", "Note"]]
    for node in nodes:
        node_table.append([
            str(node.get("type", "")),
            str(node.get("label", "")),
            str(notes.get(node.get("id", ""), "")),
        ])
    table = Table(node_table, repeatRows=1, colWidths=[80, 220, 180])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dbeafe")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (-1, -1), font_name),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(table)
    story.append(Spacer(1, 12))
    story.append(Paragraph("Connections", styles["Heading2"]))
    edge_table = [["Source", "Type", "Target"]]
    for edge in edges:
        edge_table.append([
            str(edge.get("source", "")),
            str(edge.get("label", "")),
            str(edge.get("target", "")),
        ])
    edge_table_component = Table(edge_table, repeatRows=1, colWidths=[180, 150, 180])
    edge_table_component.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dbeafe")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (-1, -1), font_name),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(edge_table_component)
    document.build(story)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="link-graph-report.pdf"'},
    )


@app.post("/api/nodes/manual", response_model=Graph)
async def add_manual_node(request: ManualNodeRequest) -> Graph:
    label = request.label.strip()
    if not label:
        raise HTTPException(status_code=400, detail="Назва вузла не може бути порожньою")
    node_id = make_node_id(request.type, label)
    nodes = {item["id"]: item for item in project_state["nodes"]}
    edges = {item["id"]: item for item in project_state["edges"]}
    nodes[node_id] = {
        "id": node_id,
        "label": label,
        "type": request.type,
        "data": {"manual": True},
    }
    if request.source_node_id:
        edge_id = f"{request.source_node_id}-{node_id}"
        edges[edge_id] = {
            "id": edge_id,
            "source": request.source_node_id,
            "target": node_id,
            "label": request.relation,
        }
    project_state["nodes"] = list(nodes.values())
    project_state["edges"] = list(edges.values())
    PROJECT_FILE.write_text(json.dumps(project_state, ensure_ascii=False, indent=2), encoding="utf-8")
    return Graph.model_validate(project_state)


@app.post("/api/nodes/note")
async def set_node_note(request: NoteRequest) -> dict:
    project_state.setdefault("notes", {})
    project_state["notes"][request.node_id] = request.note.strip()
    PROJECT_FILE.write_text(json.dumps(project_state, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"node_id": request.node_id, "note": request.note.strip()}


@app.get("/api/evidence/export")
async def export_evidence() -> StreamingResponse:
    output = BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        if EVIDENCE_FILE.exists():
            archive.write(EVIDENCE_FILE, "index.json")
        for path in EVIDENCE_DIR.rglob("*"):
            if path.is_file() and path != EVIDENCE_FILE:
                archive.write(path, path.relative_to(EVIDENCE_DIR).as_posix())
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="link-graph-evidence.zip"'},
    )


@app.post("/api/expand", response_model=Graph)
async def expand(request: ExpandRequest) -> Graph:
    if request.node_type == "username":
        values = await github_user(request.node_id)
        values.extend(await github_repositories(request.node_id))
        return build_graph(request.node_id, "username", values)
    if request.node_type == "domain":
        return build_graph(request.node_id, "domain", await dns_records(request.node_id))
    raise HTTPException(status_code=400, detail="Цей тип вузла не підтримує розширення")


@app.post("/api/link-meta")
async def link_metadata(request: LinkMetadataRequest) -> dict:
    parsed = urlparse(request.url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Потрібне посилання http:// або https://")
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            response = await client.get(request.url, headers={"User-Agent": "LinkGraph-Local/0.1"})
        response.raise_for_status()
        content = response.text[:500000]
        title_match = re.search(r"<title[^>]*>(.*?)</title>", content, re.I | re.S)
        description_match = re.search(
            r'<meta[^>]+(?:name|property)=["\'](?:description|og:description)["\'][^>]+content=["\']([^"\']+)["\']',
            content,
            re.I,
        )
        title = re.sub(r"<[^>]+>", "", title_match.group(1)).strip() if title_match else parsed.netloc
        description = description_match.group(1).strip() if description_match else ""
        return {
            "url": str(response.url),
            "title": title,
            "description": description,
            "content_type": response.headers.get("content-type", ""),
        }
    except httpx.HTTPError as error:
        raise HTTPException(status_code=502, detail=f"Не вдалося прочитати посилання: {error}")
