import json
from datetime import date
from decimal import Decimal
from fastapi.encoders import jsonable_encoder
from typing import Literal

from fastapi import APIRouter, Form, HTTPException, UploadFile
from pydantic import Field

from backend import analysis, documents, finance
from backend.models import Document, Key, Model, Revision
from backend.records import Name


class Extension(Model):
    name: Name
    permission: Literal["document.text", "statement.columns", "network.companieshouse"]
    fields: dict[Name, Name] = Field(default_factory=dict, max_length=12)


class ScanRequest(Revision):
    nodes: list[Key] = Field(min_length=1, max_length=20)
    offset: int = Field(default=0, ge=-720, le=840)
    plugins: list[Extension] = Field(default_factory=list, max_length=8)


def rules(extensions, permission):
    fields = {}
    for ext in extensions:
        if ext.permission != permission:
            raise HTTPException(422, "permission")
        for key, value in ext.fields.items():
            if permission == "statement.columns":
                if value not in finance.COLUMNS:
                    raise HTTPException(422, "column")
                fields[key] = value
            else:
                fields[(ext.name + " / " + key)[:300]] = value
    if len(fields) > 24:
        raise HTTPException(422, "limit")
    return fields


def router(store):
    api = APIRouter(prefix="/api/cases/{cid}/lab")

    def get(cid, rev):
        with store.db() as db:
            return Document.model_validate_json(store.row(db, cid, rev)["body"])

    @api.post("/statement")
    def statement(
        cid: str,
        rev: int = Form(...),
        file: UploadFile = None,
        plugins: str = Form("[]"),
    ):
        get(cid, rev)
        if not file or file.size and file.size > 12 * 1024**2:
            raise HTTPException(413, "size")
        try:
            extensions = json.loads(plugins)
            if not isinstance(extensions, list) or len(extensions) > 8:
                raise ValueError()
            columns = rules(
                [Extension.model_validate(x) for x in extensions], "statement.columns"
            )
            result = finance.parse(
                file.file.read(12 * 1024**2), file.filename or "statement", columns
            )
            if (
                len(
                    json.dumps(
                        [r.model_dump(mode="json") for r in result["rows"]],
                        ensure_ascii=False,
                    ).encode()
                )
                > 21 * 1024**2
            ):
                raise HTTPException(413, "size")
            return result
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(422, "statement") from None

    @api.post("/scan")
    def scan(cid: str, item: ScanRequest):
        fields = rules(item.plugins, "document.text")
        doc = get(cid, item.rev)
        refs = {n.id: n.data.file_id for n in doc.nodes}
        results = {}
        size = 0
        for ident in item.nodes:
            if not refs.get(ident):
                raise HTTPException(404, "file")
            with store.db() as db:
                file = store.read_file(db, cid, refs[ident])
            result = documents.inspect_file(file, item.offset, fields)
            size += len(result.model_dump_json())
            if size > 6000000:
                raise HTTPException(413, "size")
            results[ident] = result
        get(cid, item.rev)
        return results

    @api.get("/matches")
    def matches(cid: str, rev: int):
        return analysis.matches(get(cid, rev))

    @api.get("/conflicts")
    def conflicts(cid: str, rev: int, speed: int = 900):
        if not 1 <= speed <= 10000:
            raise HTTPException(422, "speed")
        return analysis.conflicts(get(cid, rev), speed)

    @api.get("/corporate")
    def corporate(cid: str, rev: int, at: date, root: str = ""):
        return analysis.corporate(get(cid, rev), at, root)

    @api.get("/finance")
    def finance_report(
        cid: str,
        rev: int,
        start: date | None = None,
        end: date | None = None,
        currency: str = "",
    ):
        if start and end and start > end:
            raise HTTPException(422, "date")
        return jsonable_encoder(
            finance.analyse(get(cid, rev).transfers, start, end, currency),
            custom_encoder={Decimal: lambda v: format(v, "f")},
        )

    return api
