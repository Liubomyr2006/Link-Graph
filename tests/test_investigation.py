import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import create_app

PASSWORD = "first passphrase!"
NEW = "second passphrase!"
PRIVATE = "PrivateToken678"
ARCHIVE = "case archive secret"


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(tmp_path)) as api:
        yield api


def auth(v):
    return {"X-Case-Session": v["session"]}


def sample(client):
    v = client.post("/api/cases", json={"name": PRIVATE, "password": PASSWORD}).json()
    path = "/api/cases/" + v["id"]
    headers = auth(v)
    data = client.post(
        path + "/files",
        headers=headers,
        data={"rev": 1},
        files={"files": (PRIVATE + ".txt", b"old content")},
    ).json()
    doc = data["document"]
    fid = doc["nodes"][0]["id"]
    doc["nodes"].append(
        {
            "id": PRIVATE,
            "label": PRIVATE,
            "type": "profile",
            "profile": {
                "full_name": PRIVATE,
                "contacts": [PRIVATE],
                "aliases": ["Bee"],
                "documents": [fid],
            },
        }
    )
    doc["edges"] = [{"id": "test", "source": PRIVATE, "target": fid, "label": PRIVATE}]
    doc["events"] = [
        {
            "id": "e",
            "place": PRIVATE,
            "title": "Event",
            "at": "2026-01-01T10:10",
            "nodes": [PRIVATE],
        }
    ]
    doc["hypotheses"] = [
        {
            "id": "h",
            "title": PRIVATE,
            "status": "paused",
            "facts": [
                {
                    "text": "Witness",
                    "node_id": fid,
                    "event_id": "e",
                    "verdict": "pending",
                }
            ],
        }
    ]
    data = client.put(path, headers=headers, json={"rev": 2, "document": doc})
    data.raise_for_status()
    return path, headers, data.json()


def test_password_rotation_and_rollback(client):
    path, h, data = sample(client)
    second = auth(client.post(path + "/unlock", json={"password": PASSWORD}).json())
    args = {"rev": 3, "current_password": PASSWORD, "password": NEW}

    def rotate(**overrides):
        return client.post(path + "/password", headers=h, json={**args, **overrides})

    assert rotate(current_password=NEW).status_code == 403
    assert rotate(rev=2).status_code == 409
    assert client.post(path + "/password", json=args).status_code == 423
    resp = rotate()
    resp.raise_for_status()
    current = auth(resp.json())
    for old in [h, second]:
        assert client.get(path, headers=old).status_code == 423
    assert client.post(path + "/unlock", json={"password": PASSWORD}).status_code == 403
    assert (
        client.post(path + "/unlock", json={"password": NEW}).json()["document"]
        == data["document"]
    )
    restored = client.post(path + "/restore/2", headers=current, json={"rev": 3}).json()
    assert restored["files"][0]["name"] == PRIVATE + ".txt"
    assert (
        client.get(
            path + "/files/" + restored["files"][0]["id"], headers=current
        ).content
        == b"old content"
    )
    store = client.app.state.store
    with store.db(True) as db:
        db.execute("UPDATE history SET body=? WHERE rev=1", (b"damaged",))
    assert (
        client.post(
            path + "/password",
            headers=current,
            json={"current_password": NEW, "password": PASSWORD, "rev": 4},
        ).status_code
        == 409
    )
    assert client.get(path, headers=current).status_code == 200


def test_secure_roundtrip_and_backup(client, tmp_path):
    path, h, data = sample(client)
    args = {"rev": 3, "password": ARCHIVE}
    assert client.post(path + "/export/lgcase", json=args).status_code == 423
    archive = client.post(path + "/export/lgcase", headers=h, json=args).content
    assert archive.startswith(b"LGCASE") and PRIVATE.encode() not in archive

    def load(blob, pw=ARCHIVE):
        return client.post(
            "/api/import", files={"file": ("a.lgcase", blob)}, data={"password": pw}
        )

    assert load(archive, NEW).status_code == 422
    assert load(archive[:-1] + bytes([archive[-1] ^ 1])).status_code == 422
    assert len(client.get("/api/cases").json()) == 1
    imported = load(archive).json()
    assert imported["protected"] and imported["document"] == data["document"]
    copy = "/api/cases/" + imported["id"]
    assert client.get(copy).status_code == 423
    assert client.post(copy + "/unlock", json={"password": ARCHIVE}).status_code == 200
    assert (
        client.get(
            copy + "/files/" + imported["files"][0]["id"], headers=auth(imported)
        ).content
        == b"old content"
    )
    client.post("/api/cases", json={"name": "Regular case 12345"})
    backup = client.post("/api/backup/encrypted", json={"password": ARCHIVE}).content
    assert backup.startswith(b"LGBACKUP") and b"Regular case 12345" not in backup

    def unpack(pw):
        return client.post(
            "/api/backup/unpack",
            files={"file": ("a.lgbackup", backup)},
            data={"password": pw},
        )

    assert unpack(PASSWORD).status_code == 422
    dbpath = Path(tmp_path) / "restore.sqlite3"
    dbpath.write_bytes(unpack(ARCHIVE).content)
    with closing(sqlite3.connect(dbpath)) as db:
        assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert db.execute("SELECT COUNT(*) FROM cases").fetchone()[0] == 3
        assert db.execute("SELECT COUNT(*) FROM protection").fetchone()[0] == 2


def test_privacy_and_validation(client):
    path, h, v = sample(client)
    url = path + "/export/"
    for fmt in ["html", "csv", "graphml", "pdf", "png", "docx"]:
        response = client.get(url + fmt + "?rev=3&redact=true", headers=h)
        assert response.status_code == 200 and PRIVATE.encode() not in response.content
    for fmt in ["zip", "json"]:
        assert (
            client.get(url + fmt + "?rev=3&redact=true", headers=h).status_code == 422
        )
    response = client.get(url + "html?rev=3", headers=h)
    assert "Witness" in response.text and "Bee" in response.text
    doc = v["document"]
    for field in ("node_id", "event_id", "verdict"):
        f = doc["hypotheses"][0]["facts"][0]
        old = f[field]
        f[field] = "missing"
        assert (
            client.put(path, headers=h, json={"rev": 3, "document": doc}).status_code
            == 422
        )
        f[field] = old
    doc["nodes"][-1]["profile"]["documents"] = ["unknown"]
    assert (
        client.put(path, headers=h, json={"rev": 3, "document": doc}).status_code == 422
    )


def test_webview_cleanup_retries_locked_cache(tmp_path, monkeypatch):
    import os

    import desktop

    calls = []
    remove = desktop.shutil.rmtree

    def delayed_release(path):
        calls.append(path)
        if len(calls) < 3:
            raise PermissionError("WebView2 cache still open")
        remove(path)

    monkeypatch.setenv("LINK_GRAPH_HOME", str(tmp_path))
    monkeypatch.setattr(desktop.shutil, "rmtree", delayed_release)
    monkeypatch.setattr(desktop.time, "sleep", lambda delay: None)
    with pytest.raises(RuntimeError, match="window failed"):
        with desktop.window_test_home():
            path = Path(os.environ["LINK_GRAPH_HOME"])
            assert path != tmp_path
            (path / "cache.tmp").touch()
            raise RuntimeError("window failed")
    assert len(calls) == 3 and not path.exists()
    assert os.environ["LINK_GRAPH_HOME"] == str(tmp_path)
