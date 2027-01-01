import hashlib
import io
import json
import sqlite3
import zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

import httpx
import pytest
from docx import Document
from fastapi.testclient import TestClient

from backend import providers
from backend.legacy import migrate
from database import Store


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("LINK_GRAPH_HOME", str(tmp_path))
    from app import create_app

    with TestClient(create_app(tmp_path)) as c:
        yield c


def create(c, name="Case"):
    response = c.post("/api/cases", json={"name": name})
    assert response.status_code == 200, response.text
    return response.json()


def url(v):
    return "/api/cases/" + v["id"]


def node(name="a"):
    return {
        "id": name,
        "label": name,
        "type": "input",
        "position": {"x": 23, "y": -34},
        "data": {"source": "Source", "pinned": True},
    }


def update(c, v):
    return c.put(url(v), json={"rev": v["rev"], "document": v["document"]})


def attach(c, v, content=b"test"):
    response = c.post(
        url(v) + "/files",
        data={"rev": v["rev"]},
        files={"files": ("file.txt", content)},
    )
    assert response.status_code == 200, response.text
    return response.json()


def export(c, v, fmt):
    result = c.get(url(v) + "/export/" + fmt, params={"rev": v["rev"]})
    assert result.status_code == 200, (result.status_code, result.content[:100])
    return result.content


def test_home(client):
    assert "Link Graph" in client.get("/").text
    assert client.get("/api/cases").json() == []
    assert client.get("/static/app.js").status_code == 200
    assert (
        client.get("/api/cases", headers={"Host": "foreign.example"}).status_code == 400
    )
    assert (
        client.post(
            "/api/backup", headers={"Origin": "http://foreign.example"}
        ).status_code
        == 403
    )


@pytest.mark.parametrize(
    "query,kind",
    [("octocat", "username"), ("a@example.com", "email"), ("example.com", "domain")],
)
def test_classification(query, kind):
    assert providers.classify(query) == kind


def test_bad_input(client):
    assert client.post("/api/search", json={"query": "bad user!"}).status_code == 400
    assert (
        client.post("/api/link-meta", json={"url": "javascript:test"}).status_code
        == 400
    )


def test_search_does_not_save_or_create_loops(client, monkeypatch):
    case = create(client)

    async def get(*args, **kw):
        return httpx.Response(
            200, json={"items": []}, request=httpx.Request("GET", "https://example.com")
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    for var in [
        "ALL_PROXY",
        "all_proxy",
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "https_proxy",
        "http_proxy",
    ]:
        monkeypatch.delenv(var, raising=False)
    response = client.post("/api/search", json={"query": "x@example.com"})
    assert response.json()["edges"] == []
    assert client.get(url(case)).json() == case


def test_separate_same_name_cases_and_restore(client):
    a, b = create(client), create(client)
    assert a["id"] != b["id"]
    a["document"]["nodes"].append(node())
    a["document"]["notes"]["a"] = "Привіт"
    updated = update(client, a).json()
    assert updated["rev"] == 2
    assert client.get(url(a)).json()["document"]["nodes"][0]["position"]["y"] == -34
    assert client.get(url(b)).json() == b
    assert update(client, a).status_code == 409
    assert client.get(url(a) + "/export/html?rev=1").status_code == 409
    assert client.delete(url(a) + "?rev=1").status_code == 409
    assert len(client.get("/api/cases?q=привіт").json()) == 1
    old = client.post(url(a) + "/restore/1", json={"rev": 2}).json()
    assert old["document"]["nodes"] == [] and old["rev"] == 3
    assert (
        client.post(url(a) + "/restore/2", json={"rev": 3}).json()["document"]
        == updated["document"]
    )


def test_conflicting_writers(client):
    v = create(client)
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: update(client, v).status_code, range(2)))
    assert sorted(results) == [200, 409]


def test_zip_separation_and_round_trip(client):
    a = attach(client, create(client, "one"), b"first")
    b = attach(client, create(client, "two"), b"second")
    a = attach(client, a, b"third")
    a["document"]["comments"] = [dict(text="Hello", created="2026-01-01")]
    a = update(client, a).json()
    assert len(a["files"]) == 2
    assert client.get(url(b) + "/files/" + a["files"][0]["id"]).status_code == 404
    b["document"]["nodes"].append(a["document"]["nodes"][0])
    assert update(client, b).status_code == 422
    blob = export(client, a, "zip")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        assert {z.read(n) for n in z.namelist() if n.startswith("evidence/")} == {
            b"first",
            b"third",
        }
        assert (
            json.loads(z.read("case.json"))["document"]["comments"][0]["text"]
            == "Hello"
        )
    copy = client.post("/api/import", files={"file": ("a.zip", blob)}).json()
    assert copy["id"] != a["id"]
    assert copy["document"] == a["document"] and len(copy["files"]) == 2
    assert client.delete(url(a) + f"?rev={a['rev']}").status_code == 200
    assert client.get(url(a)).status_code == 404
    assert client.get(
        url(copy) + "/files/" + a["files"][0]["id"] + "?verify=true"
    ).json()["valid"]


def test_tamper(client):
    a = attach(client, create(client))
    with client.app.state.store.db(True) as db:
        db.execute("UPDATE files SET content=?", (b"damaged",))
    path = url(a) + "/files/" + a["files"][0]["id"]
    assert not client.get(path + "?verify=true").json()["valid"]
    assert client.get(path).status_code == 409
    assert client.get(url(a) + "/export/zip?rev=2").status_code == 409


def test_folder_multilink(client):
    a = create(client)
    a["document"]["nodes"] = [node(), node("b")]
    a = update(client, a).json()
    data = {"rev": a["rev"], "folder": "folder", "targets": ["a", "b"]}
    a = client.post(
        url(a) + "/files", data=data, files={"files": ("dir/data.png", b"plain")}
    ).json()
    assert len(a["document"]["edges"]) == 3
    assert a["files"][0]["mime"] == "application/octet-stream"
    assert (
        client.get(url(a) + "/files/" + a["files"][0]["id"] + "?preview=true")
        .headers["content-disposition"]
        .startswith("attachment")
    )


def test_file_limit(client):
    a = create(client)
    response = client.post(
        url(a) + "/files",
        data={"rev": 1},
        files={"files": ("a.dat", b"a" * (25 * 1024**2 + 1))},
    )
    assert response.status_code == 413
    assert client.get(url(a)).json() == a


@pytest.mark.parametrize("fmt", "json png pdf docx csv html graphml".split())
def test_report(client, fmt):
    a = create(client, "Aurora")
    create(client, "Other")
    a["document"].update(
        nodes=[node(), node("b")],
        edges=[{"id": "e", "source": "a", "target": "b", "label": "Relation"}],
        notes={"a": "Україна <> &"},
        conclusions="Finished",
    )
    a["document"]["nodes"][1]["label"] = "=Formula"
    a = update(client, a).json()
    data = export(client, a, fmt)
    if fmt == "html":
        assert (
            b"Other" not in data
            and b"Aurora" in data
            and b"&lt;&gt;" in data
            and b"base64" in data
        )
    if fmt == "json":
        assert (
            client.post("/api/import", files={"file": ("a.json", data)}).json()[
                "document"
            ]
            == a["document"]
        )
    if fmt == "png":
        assert data.startswith(b"\x89PNG")
    if fmt == "csv":
        assert b"'=Formula" in data
    if fmt == "pdf":
        assert data.startswith(b"%PDF")
    if fmt == "docx":
        assert Document(io.BytesIO(data)).tables[-1].cell(1, 0).text == "Finished"
    if fmt == "graphml":
        assert len(ET.fromstring(data).findall(".//{*}node")) == 2


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {"nodes": []},
        {"nodes": [node(), node()], "edges": []},
        {"nodes": [], "edges": [dict(source="bad", target="a", id="link", label="")]},
        {"nodes": [node()], "edges": [], "notes": {"b": ""}},
    ],
)
def test_bad_import(client, payload):
    assert (
        client.post(
            "/api/import", files={"file": ("doc.json", json.dumps(payload))}
        ).status_code
        == 422
    )
    assert not client.get("/api/cases").json()


def test_legacy_readonly(client, tmp_path):
    root = tmp_path / "v1"
    (root / "evidence").mkdir(parents=True)
    (root / "cases").mkdir()
    (root / "evidence" / "file").write_bytes(b"ok")
    (root / "evidence" / "other").write_bytes(b"no")
    item = node()
    item["data"]["path"] = "/evidence/file"
    path = root / "cases" / "old.json"
    initial = json.dumps(dict(nodes=[item], edges=[], updated_at="then"))
    path.write_text(initial)
    with closing(sqlite3.connect(root / "link_graph.db")) as db:
        db.executescript(
            "CREATE TABLE comments(case_id,node_id,text,created_at); INSERT INTO comments VALUES('old','a','text','then');"
        )
    assert migrate(root, client.app.state.store)[0][1] == "imported"
    assert migrate(root, client.app.state.store)[0][1] == "skipped"
    assert path.read_text() == initial
    case = client.get("/api/cases").json()[0]
    copy = client.get(url(case)).json()
    assert copy["document"]["comments"][0]["text"] == "text"
    assert [f["sha"] for f in copy["files"]] == [hashlib.sha256(b"ok").hexdigest()]


def test_backups(client, tmp_path):
    v = attach(client, create(client))
    path = client.post("/api/backup").json()["path"]
    with closing(sqlite3.connect(path)) as db:
        assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert db.execute("SELECT id FROM cases").fetchone()[0] == v["id"]
    assert Store(tmp_path).get(v["id"]) == v
    assert list((tmp_path / "backups").glob("daily-*"))
