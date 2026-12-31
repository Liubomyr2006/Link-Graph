import io
import re
import zipfile
from pathlib import Path
from typing import get_args

import pytest
from pypdf import PdfReader

from backend import analysis, documents, finance, reports
from backend.locales import LANGUAGES, messages
from backend.models import Change, Document, EntityType, Kind, Relation

STATIC = Path(__file__).resolve().parents[1] / "static"


def test_all_catalogs_cover_the_same_controls():
    keys = set(messages("uk"))
    assert set(LANGUAGES) == {"uk", "ru", "en", "fr", "de", "zh"}
    for language in LANGUAGES:
        labels = messages(language)
        assert labels.keys() == keys
        assert all(
            text and text.strip() == text and "\ufffd" not in text
            for text in labels.values()
        )
    for module in [STATIC / "app.js", *(STATIC / "modules").glob("*.js")]:
        source = module.read_text(encoding="utf-8")
        for key in re.findall(r'\bt\("([^"]+)"\)', source):
            assert key in keys, (module.name, key)
    for action in get_args(Change.model_fields["action"].annotation):
        assert action in keys or "action." + action in keys
    assert set(get_args(Kind) + get_args(Relation)) <= keys
    for icon in get_args(EntityType.model_fields["icon"].annotation):
        assert icon in keys or "glyph." + icon in keys or icon == "user"
    with pytest.raises(ValueError):
        messages("invalid")


@pytest.mark.parametrize("language", LANGUAGES)
def test_statement_columns(language):
    t = messages(language)
    columns = ["date", "sender", "recipient", "sum", "currency", "reference"]
    header = ";".join(t[k] for k in columns)
    rows = finance.parse(
        (header + "\n2026-03-15;Bonn;北京;16,25;EUR;ref-9\n").encode(), "sample.csv"
    )
    (tx,) = rows["rows"]
    assert (tx.sender, tx.recipient, str(tx.amount), tx.reference) == (
        "Bonn",
        "北京",
        "16.25",
        "ref-9",
    )
    signed = ";".join(
        t[k] for k in ("date", "account", "counterparty", "sum", "currency")
    )
    (tx,) = finance.parse((signed + "\n2026-03-15;A;B;21;EUR").encode(), "sample.csv")[
        "rows"
    ]
    assert (tx.sender, tx.recipient) == ("B", "A")


def test_chinese_matching_and_dates():
    assert analysis.normalize("李明") == "李明"
    assert analysis.normalize("张三 62") != analysis.normalize("张四 62")
    hits = {
        m.kind: m.value
        for m in documents.extract(
            "姓名：李明；北京星光有限公司；日期：2026年3月15日；电话：13800001111",
            "L1",
            {},
        )
    }
    assert hits["person"] == "李明"
    assert hits["company"] == "北京星光有限公司"
    assert hits["date"] == "2026年3月15日"
    assert hits["phone"] == "13800001111"


@pytest.mark.parametrize("language", LANGUAGES)
def test_report_language_and_redaction(language):
    t = messages(language)
    doc = Document.model_validate(
        {
            "name": "Bonn 北京 Київ",
            "nodes": [
                {
                    "id": "a",
                    "label": "Manual",
                    "type": "profile",
                    "data": {"status": "verified"},
                },
                {"id": "b", "label": "PrivateName", "type": "file"},
            ],
            "edges": [
                {
                    "id": "e",
                    "source": "a",
                    "target": "b",
                    "label": "",
                    "caption": "evidence",
                }
            ],
            "hypotheses": [
                {
                    "id": "h",
                    "title": "Review",
                    "facts": [{"text": "Fact", "verdict": "pending"}],
                }
            ],
        }
    )
    view = {
        "rev": 1,
        "updated": "2026-03-01",
        "files": [],
        "timeline": [{"rev": 1, "at": "2026-03-01", "action": "merge"}],
        "document": doc.model_dump(),
    }
    original = doc.model_dump()
    assert (
        reports.edge_text({"label": "person · p.2 · Kyiv", "caption": "mention"}, t)
        == f"{t['person']} · {t['page']} 2 · Kyiv"
    )
    assert (
        reports.edge_text({"label": "person · p.2 · Kyiv"}, t) == "person · p.2 · Kyiv"
    )
    for fmt in ("csv", "html", "docx", "pdf"):
        data = reports.report(view, fmt, language)
        if fmt == "docx":
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                text = archive.read("word/document.xml").decode()
        elif fmt == "pdf":
            text = "".join(p.extract_text() for p in PdfReader(io.BytesIO(data)).pages)
            assert "Київ" in text
        else:
            text = data.decode("utf-8-sig")
        for term in (
            t["nodes"],
            t["verified"],
            t["action.merge"],
            t["needsCheck"],
            "PrivateName",
            "Manual",
        ):
            assert "".join(term.split()) in "".join(text.split()), (fmt, language, term)
    assert view["document"] == original
    safe = reports.report(reports.redacted(view, language), "html", language).decode()
    assert t["redactedGraph"] in safe and t["nodeKind"] + " 1" in safe
    assert "PrivateName" not in safe and "Київ" not in safe
