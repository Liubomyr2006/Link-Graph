import hashlib
import io
import json
from datetime import date
from decimal import Decimal

import pytest
from docx import Document as Word
from fastapi.testclient import TestClient
from openpyxl import Workbook
from PIL import Image, TiffImagePlugin
from reportlab.pdfgen.canvas import Canvas

from app import create_app
from backend import analysis, finance
from backend.documents import inspect_file
from backend.models import Document

CSV = b"""date,from,to,amount,currency,id
2026-03-01,A,B,50000,EUR,one
2026-03-02,B,C,49500,EUR,two
2026-03-03,C,A,48900,EUR,three
2026-03-01,A,B,123.45,USD,four
2026-99-99,X,Y,5,EUR,mistake
"""


def case(**kwargs):
    return Document(
        name="Sample",
        nodes=[dict(id=k, type="profile", label=k) for k in "ABCD"],
        edges=[],
        **kwargs,
    )


def scan(raw, **kwargs):
    return inspect_file(
        {"sha": hashlib.sha256(raw).hexdigest(), "content": raw}, **kwargs
    )


def test_csv():
    data = finance.parse(CSV, "bank.csv")
    assert data["invalid"] == [6]
    rows = data["rows"]
    assert rows[0].id == finance.parse(CSV, "copy.csv")["rows"][0].id
    eur, usd = finance.analyse(rows)
    assert eur["cycles"][0]["returned"] == 48900 and eur["cycles"][0]["path"] == [
        "A",
        "B",
        "C",
        "A",
    ]
    assert usd["total"] == Decimal("123.45")
    assert eur["flags"][0][0] == "transit"
    assert not finance.analyse(rows, date(2026, 3, 2))[0]["cycles"]


def test_activity():
    raw = (
        b"date,from,to,amount,currency\n"
        + b"2026-01-02,A,B,10,EUR\n" * 6
        + b"2026-01-01,B,C,400,EUR\n2026-01-03,B,E,10,EUR\n"
    )
    rows = finance.parse(raw, "a")["rows"]
    assert len(set(r.id for r in rows)) == 8
    assert {row[0] for row in finance.analyse(rows)[0]["flags"]} >= {
        "amount",
        "frequency",
    }


def workbook():
    book = Workbook()
    sheet = book.active
    sheet.append(["day", "from", "to", "amount", "currency"])
    sheet.append(["2026-03-01", "Mira", "Aurora GmbH", 1.20, "EUR"])
    buf = io.BytesIO()
    book.save(buf)
    return buf.getvalue()


def test_office():
    raw = workbook()
    assert finance.parse(raw, "test.xlsx")["rows"][0].amount == Decimal("1.2")
    result = scan(raw)
    assert result.format == "XLSX" and any(
        m.where == "Sheet!C2" for m in result.mentions
    )
    doc = Word()
    doc.add_paragraph("Олександр Коваленко")
    doc.add_page_break()
    doc.add_paragraph("Invoice ID: 12345")
    buf = io.BytesIO()
    doc.save(buf)
    result = scan(buf.getvalue(), fields={"Invoice": "Invoice ID:"})
    assert result.meta["creator"]
    assert any(m.value == "Олександр Коваленко" for m in result.mentions)
    assert any(
        m.kind == "Invoice" and m.where.startswith("p.2") for m in result.mentions
    )


def test_pdf_and_text():
    buf = io.BytesIO()
    p = Canvas(buf)
    p.drawString(50, 600, "Page 1")
    p.showPage()
    p.drawString(50, 600, "user@example.org")
    p.save()
    s = scan(buf.getvalue())
    assert (
        s.format == "PDF"
        and s.mentions[0].where == "p.2"
        and s.mentions[0].value == "user@example.org"
    )
    raw = "Alexander Kovalenko\nExample GmbH\nAddress: 10 River Road\n2026-05-01\n+49 123 456 7890\nhello@example.org\nGB82 WEST 1234 5698 7654 32\nЄДРПОУ 12345678\nexample.org\n192.0.2.1".encode()
    s = scan(raw)
    assert {m.kind for m in s.mentions} >= {
        "email",
        "iban",
        "ip",
        "domain",
        "company",
        "address",
        "registration",
        "date",
        "phone",
        "person",
    }


def photo():
    buf = io.BytesIO()
    exif = Image.Exif()
    exif[271] = "Sample Device"
    exif[306] = "2026:03:04 12:10:00"
    rational = TiffImagePlugin.IFDRational
    exif[34853] = {
        1: "N",
        2: tuple(map(rational, [52, 30, 0])),
        3: "E",
        4: tuple(map(rational, [13, 0, 0])),
    }
    Image.new("RGB", (32, 32), "red").save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def test_exif():
    s = scan(photo(), offset=60)
    assert s.format == "JPEG" and s.meta["make"] == "Sample Device"
    assert s.at == "2026-03-04T11:10" and s.lat == 52.5 and s.lon == 13
    assert len(s.fingerprint) == 16
    assert not inspect_file({"sha": "0" * 64, "content": b"bad"}).valid


def test_ofx():
    raw = b"<OFX><STMTRS><CURDEF>EUR<BANKACCTFROM><ACCTID>123</BANKACCTFROM><BANKTRANLIST><STMTTRN><DTPOSTED>20260401100000<TRNAMT>-123.45<FITID>2<NAME>Station</STMTTRN></BANKTRANLIST></STMTRS></OFX>"
    tx = finance.parse(raw, "x.ofx")["rows"][0]
    assert (tx.sender, tx.recipient, tx.day, tx.amount) == (
        "123",
        "Station",
        date(2026, 4, 1),
        Decimal("123.45"),
    )


def test_resolution():
    d = case()
    for n, label in zip(
        d.nodes,
        [
            "Alexander Kovalenko",
            "Олександр Коваленко",
            "A. Kovalenko",
            "Anna Kovalenko",
        ],
    ):
        n.label = label
    pairs = {(h["a"], h["b"]): h["reasons"] for h in analysis.matches(d)["pairs"]}
    assert "name" in pairs["A", "B"] and "initial" in pairs["B", "C"]
    assert ("A", "D") not in pairs
    d.dismissed = [("A", "B")]
    assert len(analysis.matches(d)["pairs"]) == len(pairs) - 1


def test_stakes_and_conflicts():
    roles = [
        dict(id=a, owner=a, company=b, share=v, source=a, role="owner")
        for a, b, v in (("A", "B", 60), ("B", "C", 80), ("C", "D", 50))
    ]
    d = case(
        roles=roles,
        events=[
            dict(
                id=a,
                title=a,
                nodes=["A"],
                lat=lat,
                lon=lon,
                at="2026-01-01T14:" + minute,
                trust=trust,
            )
            for a, minute, lat, lon, trust in [
                ("Berlin", "00", 52, 13, 70),
                ("Paris", "20", 48, 2, 90),
            ]
        ],
        claims=[
            dict(id=x, subject="A", kind="birth", value=x, source=x)
            for x in ("1990", "1999")
        ],
    )
    assert analysis.corporate(d, date.today(), "A")["totals"]["D"] == 24
    d.roles[0].end = date(2020, 1, 1)
    assert "D" not in analysis.corporate(d, date(2021, 1, 1), "A")["totals"]
    flags = analysis.conflicts(d, 900)["flags"]
    assert [f["kind"] for f in flags] == ["birth", "travel"]
    assert flags[-1]["trust"] == [70, 90]


def test_audit_and_access(tmp_path):
    app = create_app(tmp_path)
    api = TestClient(app)
    created = api.post("/api/cases", json={"name": "Test"}).json()
    cid = created["id"]
    path = "/api/cases/" + cid
    password = "secure archive 2026"
    case_data = api.post(
        path + "/files", data={"rev": 1}, files={"files": ("secretname.jpg", photo())}
    ).json()
    nid = case_data["document"]["nodes"][0]["id"]
    key = api.post(path + "/protect", json={"rev": 2, "password": password}).json()
    h = {"X-Case-Session": key["session"]}
    assert api.get(path + "/audit").status_code == 423
    assert api.get(path + "/lab/matches?rev=2").status_code == 423
    assert (
        api.post(path + "/lab/scan", json={"rev": 2, "nodes": [nid]}).status_code == 423
    )
    assert (
        api.post(
            path + "/lab/scan",
            headers=h,
            json={
                "rev": 2,
                "nodes": [nid],
                "plugins": [{"name": "bad", "permission": "network.companieshouse"}],
            },
        ).status_code
        == 422
    )
    scans = api.post(
        path + "/lab/scan", headers=h, json={"rev": 2, "nodes": [nid]}
    ).json()
    assert scans[nid]["format"] == "JPEG"
    statements = api.post(
        path + "/lab/statement",
        headers=h,
        data={"rev": 2},
        files={"file": ("rows.csv", CSV)},
    ).json()
    doc = case_data["document"]
    doc.update(scans=scans, transfers=statements["rows"])
    saved = api.put(path, headers=h, json={"document": doc, "rev": 2, "action": "scan"})
    assert saved.status_code == 200
    assert api.get(path + "/lab/finance?rev=2", headers=h).status_code == 409
    assert api.get(path + "/lab/finance?rev=3", headers=h).json()[0]["count"] == 3
    assert api.get(path + "/export/json?rev=3", headers=h).status_code == 200
    new = api.post(
        path + "/password",
        headers=h,
        json={"rev": 3, "current_password": password, "password": password + "!"},
    )
    assert new.status_code == 200
    h = {
        "X-Case-Session": api.post(
            path + "/unlock", json={"password": password + "!"}
        ).json()["session"]
    }
    log = api.get(path + "/audit", headers=h).json()
    assert [r["action"] for r in log["rows"][:3]] == [
        "unlock",
        "password",
        "export.json",
    ]
    assert b"secretname" not in app.state.store.path.read_bytes()
    restored = api.post(path + "/restore/2", headers=h, json={"rev": 3}).json()
    assert not restored["document"]["transfers"]
    with app.state.store.db(True) as db:
        db.execute("DELETE FROM audit WHERE cid=? AND seq=3", (cid,))
    assert api.get(path + "/audit", headers=h).status_code == 409


def test_private_transfer_and_redaction(tmp_path):
    api = TestClient(create_app(tmp_path))
    password = "one example passphrase"
    data = api.post("/api/cases", json={"name": "Test", "password": password}).json()
    path = "/api/cases/" + data["id"]
    headers = {"X-Case-Session": data["session"]}
    doc = case(
        roles=[
            dict(
                id="r",
                owner="A",
                company="B",
                role="owner",
                share="60",
                source="private-source",
            )
        ],
        claims=[
            dict(
                id="cl",
                kind="birth",
                subject="A",
                value="private-claim",
                source="private-source",
            )
        ],
        transfers=finance.parse(CSV, "private-bank")["rows"],
    )
    saved = api.put(
        path, headers=headers, json={"rev": 1, "document": doc.model_dump(mode="json")}
    ).json()
    blob = api.post(
        path + "/export/lgcase", headers=headers, json={"rev": 2, "password": password}
    )
    assert blob.status_code == 200 and b"private-bank" not in blob.content
    other = api.post(
        "/api/import",
        data={"password": password},
        files={"file": ("copy.lgcase", blob.content)},
    ).json()
    assert other["document"] == saved["document"]
    html = api.get(path + "/export/html?rev=2&redact=true", headers=headers)
    assert html.status_code == 200 and b"private-" not in html.content
    assert (
        api.get(path + "/audit", headers=headers).json()["rows"][0]["action"]
        == "export.html.redacted"
    )


def test_invalid_and_mapped_statements(tmp_path):
    api = TestClient(create_app(tmp_path))
    view = api.post("/api/cases", json={"name": "Finance"}).json()
    path = "/api/cases/" + view["id"] + "/lab/statement"
    raw = b"date;account;counterparty;gross;currency\n2026-03-01;Office;A;-18,20;EUR\n"

    def preview(permission):
        ext = [
            {
                "name": "Sample bank",
                "permission": permission,
                "fields": {"gross": "amount"},
            }
        ]
        return api.post(
            path,
            files={"file": ("example.csv", raw)},
            data={"rev": 1, "plugins": json.dumps(ext)},
        )

    assert preview("document.text").status_code == 422
    assert preview("statement.columns").json()["rows"][0]["sender"] == "Office"
    assert (
        api.post(path, files={"file": ("bad.csv", b"bad")}, data={"rev": 1}).status_code
        == 422
    )


def test_overlapping_ownership_and_multiple_routes():
    roles = [
        dict(id=str(i), owner=a, company=b, share=v, source=a, role="owner")
        for i, (a, b, v) in enumerate(
            [("A", "B", 60), ("B", "C", 50), ("A", "C", 55), ("C", "A", 10)]
        )
    ]
    d = case(roles=roles)
    result = analysis.corporate(d, date.today(), "A")
    assert result["cycles"] and result["totals"]["C"] == 85
    assert analysis.conflicts(d, 900)["flags"][0]["kind"] == "ownership"


def test_audit_changed_fields_and_history(tmp_path):
    app = create_app(tmp_path)
    api = TestClient(app)
    c = app.state.store.create(case().model_dump(mode="json"))
    path = "/api/cases/" + c["id"]
    doc = c["document"]
    doc["nodes"][0]["data"]["tag"] = "TAG"
    api.put(path, json={"rev": 1, "document": doc})
    assert "data.tag" in api.get(path + "/audit").json()["rows"][0]["changes"][0]
    with app.state.store.db(True) as db:
        db.execute("UPDATE history SET body='{}' WHERE rev=1")
    assert api.get(path + "/audit").status_code == 409


def test_examples(tmp_path):
    from pathlib import Path

    examples = Path(__file__).resolve().parents[1] / "examples"
    api = TestClient(create_app(tmp_path))
    response = api.post(
        "/api/import",
        files={"file": ("sample.json", (examples / "ownership.json").read_bytes())},
    )
    view = response.json()
    path = "/api/cases/" + view["id"] + "/lab/"
    assert (
        api.get(path + "corporate?root=0&at=2026-03-01&rev=1").json()["totals"]["3"]
        == 24
    )
    assert len(api.get(path + "matches?rev=1").json()["pairs"]) == 3
    assert api.get(path + "conflicts?rev=1").json()["flags"][0]["kind"] == "travel"
    rows = finance.parse((examples / "statement.csv").read_bytes(), "demo.csv")["rows"]
    assert finance.analyse(rows)[0]["cycles"][0]["returned"] == 48900
