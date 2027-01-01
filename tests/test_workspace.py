import io
import sqlite3
import zipfile

import pytest
from fastapi.testclient import TestClient

from app import create_app

PASSWORD = "a local passphrase 2.4"
CASE = "sensitive title 42"


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(tmp_path)) as c:
        yield c


def auth(data):
    return {"X-Case-Session": data["session"]}


def unlock(client, path):
    response = client.post(path + "/unlock", json={"password": PASSWORD})
    assert response.status_code == 200
    return response.json()


def test_encrypted_case(client, tmp_path):
    weak = client.post("/api/cases", json={"name": CASE, "password": "short"})
    assert weak.status_code == 422 and b"short" not in weak.content
    v = client.post("/api/cases", json={"name": CASE, "password": PASSWORD}).json()
    path = "/api/cases/" + v["id"]
    headers = auth(v)
    assert v["protected"] and PASSWORD not in str(v)
    assert client.get(path).status_code == 423
    assert client.post(path + "/touch").status_code == 423
    assert client.post(path + "/touch", headers=headers).status_code == 200
    assert CASE not in client.get("/api/cases").text
    assert client.get("/api/cases", params={"q": CASE}).json() == []
    assert (
        client.post(path + "/unlock", json={"password": "bad-passphrase"}).status_code
        == 403
    )
    assert client.get(path, headers=headers).json()["document"]["name"] == CASE
    data = client.post(
        path + "/files",
        headers=headers,
        data={"rev": v["rev"]},
        files={"files": ("secret-title.pdf", b"%PDF-privateBytes")},
    ).json()
    fid = data["files"][0]["id"]
    fp = path + "/files/" + fid
    assert client.get(fp, headers=headers).content == b"%PDF-privateBytes"
    assert client.get(fp + "?verify=true", headers=headers).json()["valid"]
    export = path + "/export/zip?rev=2"
    assert (
        zipfile.ZipFile(io.BytesIO(client.get(export, headers=headers).content)).read(
            "evidence/" + fid
        )
        == b"%PDF-privateBytes"
    )
    assert client.post(path + "/lock", headers=headers).status_code == 200
    for target in (path, fp, fp + "?preview=true", export, path + "/export/json?rev=2"):
        assert client.get(target, headers=headers).status_code == 423
    assert (
        client.post(path + "/restore/1", json={"rev": 2}, headers=headers).status_code
        == 423
    )
    assert (
        client.post(
            path + "/files", data={"rev": 2}, files={"files": ("more", b"data")}
        ).status_code
        == 423
    )
    assert (
        client.put(path, json={"rev": 2, "document": data["document"]}).status_code
        == 423
    )
    assert client.delete(path + "?rev=2").status_code == 423
    backup = client.app.state.store.backup()
    for db in (client.app.state.store.path, backup):
        for secret in (CASE, PASSWORD, "secret-title.pdf", "privateBytes"):
            assert secret.encode() not in db.read_bytes()
    with TestClient(create_app(tmp_path)) as other:
        assert other.get(path, headers=headers).status_code == 423
        fresh = unlock(other, path)
        assert fresh["files"][0]["name"] == "secret-title.pdf"
        restored = other.post(
            path + "/restore/1", json={"rev": 2}, headers=auth(fresh)
        ).json()
        assert restored["files"] == []
        returned = other.post(
            path + "/restore/2", json={"rev": 3}, headers=auth(fresh)
        ).json()
        assert returned["files"][0]["name"] == "secret-title.pdf"
        with sqlite3.connect(backup) as db:
            assert isinstance(db.execute("SELECT body FROM cases").fetchone()[0], bytes)


def test_seal_existing_and_detect_tampering(client):
    v = client.post("/api/cases", json={"name": CASE}).json()
    path = "/api/cases/" + v["id"]
    v = client.post(
        path + "/files",
        data={"rev": 1},
        files={"files": ("old-filename", b"private-data")},
    ).json()
    doc = v["document"]
    doc["name"] = "updated-secret"
    doc["nodes"] = []
    client.put(path, json={"rev": 2, "document": doc}).raise_for_status()
    assert (
        client.post(
            path + "/protect", json={"rev": 2, "password": PASSWORD}
        ).status_code
        == 409
    )
    locked = client.post(
        path + "/protect", json={"rev": 3, "password": PASSWORD}
    ).json()
    store = client.app.state.store
    for value in (CASE, "updated-secret", "old-filename", "private-data"):
        assert value.encode() not in store.path.read_bytes()
    another = client.post("/api/cases", json={"name": "B", "password": PASSWORD}).json()
    assert client.get(path, headers=auth(another)).status_code == 423
    assert client.get(path, headers=auth(locked)).status_code == 200
    restored = client.post(
        path + "/restore/2", json={"rev": 3}, headers=auth(locked)
    ).json()
    fid = restored["files"][0]["id"]
    assert (
        client.get(path + "/files/" + fid, headers=auth(locked)).content
        == b"private-data"
    )
    with store.db(True) as db:
        db.execute("UPDATE files SET content=? WHERE id=?", (b"damaged", fid))
    assert client.get(path + "/files/" + fid, headers=auth(locked)).status_code == 409
    with store.db(True) as db:
        db.execute("UPDATE cases SET body=? WHERE id=?", (b"bad", v["id"]))
    assert client.get(path, headers=auth(locked)).status_code == 409


def test_event_and_custom_schema(client):
    v = client.post("/api/cases", json={"name": "Test"}).json()
    path = "/api/cases/" + v["id"]
    doc = v["document"]
    doc["types"] = [
        {
            "id": "custom:station",
            "kind": "node",
            "name": "Station",
            "icon": "house",
            "color": "#aaccee",
            "fields": ["Code"],
        },
        {
            "id": "custom:train",
            "kind": "edge",
            "name": "Train",
            "icon": "link",
            "color": "#acaa22",
            "fields": ["Line"],
        },
    ]
    doc["nodes"] = [
        {"id": k, "type": "custom:station", "label": k, "properties": {"Code": k}}
        for k in ("a", "b")
    ]
    doc["edges"] = [
        {
            "id": "ab",
            "label": "Run",
            "source": "a",
            "target": "b",
            "relation": "custom:train",
            "properties": {"Line": "RE5"},
        }
    ]
    doc["events"] = [
        {
            "id": "one",
            "title": "Departure",
            "at": "2026-02-01T14:30",
            "nodes": ["a"],
            "starts": ["ab"],
            "lat": 50.7,
            "lon": 7.1,
            "place": "Bonn",
        }
    ]
    v = client.put(path, json={"rev": 1, "document": doc}).json()
    raw = client.get(path + "/export/zip?rev=2").content
    copy = client.post("/api/import", files={"file": ("test.zip", raw)}).json()
    assert copy["document"] == v["document"]
    for fmt in ("csv", "html"):
        data = client.get(path + "/export/" + fmt + "?rev=2").text
        assert all(w in data for w in ("Bonn", "RE5", "Departure", "Station"))
    for override in (
        {"at": "2026-02-30T14:30"},
        {"nodes": ["missing"]},
        {"starts": ["bad"]},
        {"lat": 91},
        {"lon": None},
        {"ends": ["ab"]},
    ):
        bad = dict(doc, events=[dict(doc["events"][0], **override)])
        assert client.put(path, json={"rev": 2, "document": bad}).status_code == 422
    for bad in (
        dict(doc, types=[]),
        dict(doc, types=doc["types"] * 2),
        dict(doc, events=doc["events"] * 2),
    ):
        assert client.put(path, json={"rev": 2, "document": bad}).status_code == 422
