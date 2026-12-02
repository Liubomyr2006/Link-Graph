from io import BytesIO

from fastapi.testclient import TestClient

from app import app, classify


client = TestClient(app)


def test_classify_supported_inputs():
    assert classify("octocat") == "username"
    assert classify("octocat@example.com") == "email"
    assert classify("example.com") == "domain"


def test_search_rejects_invalid_input():
    response = client.post("/api/search", json={"query": "not valid !!!"})
    assert response.status_code == 400


def test_index_returns_html():
    response = client.get("/")
    assert response.status_code == 200
    assert "Link Graph" in response.text


def test_add_link_evidence():
    response = client.post(
        "/api/evidence",
        data={
            "source_node_id": "email:test",
            "relation": "доказ",
            "link": "https://example.com/evidence",
        },
    )
    assert response.status_code == 200
    assert any(node["type"] == "link" for node in response.json()["nodes"])


def test_rejects_invalid_link():
    response = client.post(
        "/api/evidence",
        data={
            "source_node_id": "email:test",
            "link": "javascript:alert(1)",
        },
    )
    assert response.status_code == 400


def test_add_file_evidence():
    response = client.post(
        "/api/evidence",
        data={"source_node_id": "email:test", "relation": "скриншот"},
        files={"files": ("proof.png", BytesIO(b"image"), "image/png")},
    )
    assert response.status_code == 200
    assert any(node["type"] == "image" for node in response.json()["nodes"])


def test_add_manual_node():
    response = client.post(
        "/api/nodes/manual",
        json={"label": "Ручний доказ", "type": "input", "relation": "пов'язано"},
    )
    assert response.status_code == 200
    assert any(node["label"] == "Ручний доказ" for node in response.json()["nodes"])


def test_save_and_read_note():
    response = client.post(
        "/api/nodes/note",
        json={"node_id": "manual:test", "note": "Перевірити джерело"},
    )
    assert response.status_code == 200
    assert response.json()["note"] == "Перевірити джерело"


def test_save_project():
    response = client.post(
        "/api/project",
        json={
            "nodes": [{"id": "test:1", "label": "Test", "type": "input", "data": {}}],
            "edges": [],
            "notes": {"test:1": "Нотатка"},
        },
    )
    assert response.status_code == 200
    assert response.json()["notes"]["test:1"] == "Нотатка"


def test_save_and_list_case():
    response = client.post(
        "/api/cases",
        json={
            "name": "Тестове розслідування",
            "graph": {
                "nodes": [{"id": "test:1", "label": "Test", "type": "input", "data": {}}],
                "edges": [],
                "notes": {},
            },
        },
    )
    assert response.status_code == 200
    case_id = response.json()["id"]

    listing = client.get("/api/cases")
    assert listing.status_code == 200
    assert any(case["id"] == case_id for case in listing.json())

    delete = client.delete(f"/api/cases/{case_id}")
    assert delete.status_code == 200


def test_import_project():
    response = client.post(
        "/api/project/import",
        files={
            "file": (
                "project.json",
                b'{"nodes":[{"id":"test:1","label":"Test","type":"input","data":{}}],"edges":[],"notes":{}}',
                "application/json",
            )
        },
    )
    assert response.status_code == 200
    assert len(response.json()["nodes"]) == 1


def test_html_report():
    response = client.get("/api/report")
    assert response.status_code == 200
    assert "Link Graph" in response.text


def test_update_case():
    created = client.post(
        "/api/cases",
        json={
            "name": "Case update test",
            "graph": {"nodes": [], "edges": [], "notes": {}},
        },
    )
    case_id = created.json()["id"]
    updated = client.put(
        f"/api/cases/{case_id}",
        json={
            "nodes": [{"id": "test:1", "label": "Test", "type": "input", "data": {}}],
            "edges": [],
            "notes": {},
        },
    )
    assert updated.status_code == 200
    assert updated.json()["node_count"] == 1
    assert client.delete(f"/api/cases/{case_id}").status_code == 200


def test_comment_search_and_case_export():
    created = client.post(
        "/api/cases",
        json={
            "name": "Searchable case",
            "graph": {"nodes": [{"id": "test:1", "label": "Target", "type": "input", "data": {}}], "edges": [], "notes": {}},
        },
    )
    assert created.status_code == 200
    case_id = created.json()["id"]

    comment = client.post(
        "/api/comments",
        json={"case_id": case_id, "node_id": "test:1", "text": "Important finding"},
    )
    assert comment.status_code == 200
    assert client.get("/api/comments", params={"case_id": case_id}).status_code == 200
    assert any(item["id"] == case_id for item in client.get("/api/case-search", params={"q": "Searchable"}).json())
    assert client.get(f"/api/cases/{case_id}/export").status_code == 200
    assert client.get("/api/report/pdf").status_code == 200
    assert client.delete(f"/api/cases/{case_id}").status_code == 200
