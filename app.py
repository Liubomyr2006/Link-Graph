import hashlib
import json
import mimetypes
from pathlib import Path
from tempfile import SpooledTemporaryFile
from urllib.parse import quote

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend import archives, evidence, lab, providers, reports
from backend.locales import Language
from backend.models import (
    Change,
    ChangePassword,
    NewCase,
    Protect,
    Revision,
    Settings,
    Unlock,
)
from backend.vault import session
from database import Store, root_path

STATIC = Path(__file__).resolve().parent / "static"


def create_app(root=None):
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("text/css", ".css")
    service = FastAPI(title="Link Graph Desktop", version="0.4.1")
    service.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )
    service.mount("/static", StaticFiles(directory=STATIC))
    service.include_router(providers.router)
    store = Store(root or root_path())
    service.state.store = store
    service.include_router(lab.router(store))

    @service.middleware("http")
    async def local(request: Request, call_next):
        origin = request.headers.get("origin")
        if (
            origin and origin != f"{request.url.scheme}://{request.headers.get('host')}"
        ) or request.headers.get("sec-fetch-site") == "cross-site":
            return Response(status_code=403)
        if (
            int(request.headers.get("content-length", 0))
            > evidence.MAX_IMPORT + 1048576
        ):
            return Response(status_code=413)
        context = session.set(request.headers.get("x-case-session", ""))
        try:
            response = await call_next(request)
        finally:
            session.reset(context)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path == "/":
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
            )
        return response

    @service.exception_handler(httpx.HTTPError)
    def upstream(request, exc):
        return JSONResponse({"detail": "network"}, status_code=502)

    @service.exception_handler(RequestValidationError)
    @service.exception_handler(ValidationError)
    def invalid(request, exc):
        return JSONResponse({"detail": "invalid"}, status_code=422)

    @service.get("/", include_in_schema=False)
    def index():
        return FileResponse(STATIC / "index.html")

    @service.get("/api/settings")
    def preferences():
        with store.db() as db:
            row = db.execute("SELECT value FROM preferences WHERE id=1").fetchone()
            return json.loads(row[0]) if row else {}

    @service.put("/api/settings")
    def set_preferences(settings: Settings):
        with store.db(True) as db:
            db.execute(
                "INSERT OR REPLACE INTO preferences(id,value) VALUES(1,?)",
                (settings.model_dump_json(),),
            )
        return settings

    @service.get("/api/cases")
    def listing(q: str = ""):
        return store.listing(q)

    @service.post("/api/cases")
    def create(item: NewCase):
        password = item.password.get_secret_value() if item.password else None
        return store.create(
            dict(name=item.name, description=item.description, nodes=[], edges=[]),
            password=password,
        )

    @service.post("/api/cases/{cid}/protect")
    def protect(cid: str, item: Protect):
        return store.protect(cid, item.rev, item.password.get_secret_value())

    @service.post("/api/cases/{cid}/password")
    def password_change(cid: str, item: ChangePassword):
        return store.protect(
            cid,
            item.rev,
            item.password.get_secret_value(),
            item.current_password.get_secret_value(),
        )

    def download_bytes(data, name):
        return Response(
            data,
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{name}"'},
        )

    @service.post("/api/cases/{cid}/export/lgcase")
    def encrypted_export(cid: str, item: Protect):
        payload = archives.pack_case(
            store, cid, item.rev, item.password.get_secret_value()
        )
        store.record(cid, "export.lgcase", item.rev)
        return download_bytes(payload, f"case-v{item.rev}.lgcase")

    @service.post("/api/backup/encrypted")
    def encrypted_backup(item: Unlock):
        return download_bytes(
            archives.pack_database(store, item.password.get_secret_value()),
            "linkgraph.lgbackup",
        )

    @service.post("/api/backup/unpack")
    def unpack_backup(
        file: UploadFile, password: str = Form(..., min_length=10, max_length=512)
    ):
        data = archives.decrypt(
            archives.BACKUP, password, file.file.read(evidence.MAX_IMPORT + 65)
        )
        if not data.startswith(b"SQLite format 3\x00"):
            raise HTTPException(422, "invalid")
        return download_bytes(data, "linkgraph-v2.sqlite3")

    @service.post("/api/cases/{cid}/unlock")
    def unlock(cid: str, item: Unlock):
        return store.unlock(cid, item.password.get_secret_value())

    @service.post("/api/cases/{cid}/touch")
    def touch(cid: str):
        with store.db() as db:
            store.vault.key(db, cid)
        return {"ok": True}

    @service.post("/api/cases/{cid}/lock")
    def lock(cid: str):
        store.vault.forget(cid)
        return {"locked": True}

    @service.post("/api/import")
    def ingest(file: UploadFile, password: str | None = Form(None, max_length=512)):
        data = file.file.read(evidence.MAX_IMPORT + 65)
        if data.startswith(archives.CASE) or (file.filename or "").lower().endswith(
            ".lgcase"
        ):
            if not password or len(password) < 10:
                raise HTTPException(422, "archive")
            payload = archives.decrypt(archives.CASE, password, data)
            if not payload.startswith(b"PK"):
                raise HTTPException(422, "invalid")
            return evidence.read_import(store, payload, password)
        if password:
            raise HTTPException(422, "invalid")
        return evidence.read_import(store, data)

    @service.post("/api/backup")
    def backup():
        return {"path": str(store.backup())}

    @service.get("/api/cases/{cid}/audit")
    def audit_log(cid: str, offset: int = 0):
        return store.log(cid, max(0, offset))

    @service.get("/api/cases/{cid}")
    def get(cid: str):
        return store.get(cid)

    @service.put("/api/cases/{cid}")
    def save(cid: str, item: Change):
        return store.update(cid, item)

    @service.delete("/api/cases/{cid}")
    def delete(cid: str, rev: int):
        store.delete(cid, rev)
        return {"deleted": cid}

    @service.post("/api/cases/{cid}/restore/{old}")
    def restore(cid: str, old: int, item: Revision):
        return store.restore(cid, old, item.rev)

    @service.post("/api/cases/{cid}/files")
    def upload(
        cid: str,
        rev: int = Form(...),
        files: list[UploadFile] = File(...),
        targets: list[str] = Form([]),
        source: str = Form(""),
        folder: str = Form(""),
    ):
        uploads = []
        total = 0
        for f in files:
            content = f.file.read(evidence.MAX_FILE + 1)
            total += len(content)
            if total > evidence.MAX_IMPORT or len(content) > evidence.MAX_FILE:
                raise HTTPException(413, "size")
            uploads.append((f.filename or "file", content))
        return evidence.attach(store, cid, rev, uploads, targets, source, folder)

    @service.get("/api/cases/{cid}/files/{fid}")
    def download(cid: str, fid: str, preview: bool = False, verify: bool = False):
        f = store.file(cid, fid)
        valid = hashlib.sha256(f["content"]).hexdigest() == f["sha"]
        if verify:
            return {"valid": valid}
        if not valid:
            raise HTTPException(409, "integrity")
        mode = (
            "inline"
            if preview and f["mime"] != "application/octet-stream"
            else "attachment"
        )
        return Response(
            f["content"],
            media_type=f["mime"],
            headers={
                "Content-Disposition": mode
                + "; filename*=UTF-8''"
                + quote(Path(f["name"]).name, safe="")
            },
        )

    @service.get("/api/cases/{cid}/export/{fmt}")
    def export(
        cid: str, fmt: str, rev: int, redact: bool = False, lang: Language = "en"
    ):
        kinds = {
            "zip": "application/zip",
            "html": "text/html",
            "pdf": "application/pdf",
            "csv": "text/csv",
            "graphml": "application/graphml+xml",
            "png": "image/png",
            "json": "application/json",
            "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }
        if redact and fmt in ("json", "zip"):
            raise HTTPException(422, "invalid")
        if fmt not in kinds:
            raise HTTPException(404)
        params = dict(
            media_type=kinds[fmt],
            headers={
                "Content-Disposition": f'attachment; filename="link-graph-{cid[:8]}-v{rev}.{fmt}"'
            },
        )
        if fmt == "zip":
            fp = SpooledTemporaryFile(max_size=8388608)
            try:
                evidence.archive(store, cid, rev, fp)
                fp.seek(0)
                store.record(cid, "export.zip", rev)
            except Exception:
                fp.close()
                raise

            def stream():
                with fp:
                    while chunk := fp.read(65536):
                        yield chunk

            return StreamingResponse(stream(), **params)
        view = store.get(cid)
        if view["rev"] != rev:
            raise HTTPException(409, "conflict")
        content = (
            json.dumps(view["document"], ensure_ascii=False, indent=2)
            if fmt == "json"
            else reports.report(
                reports.redacted(view, lang) if redact else view, fmt, lang
            )
        )
        store.record(cid, "export." + fmt + (".redacted" if redact else ""), rev)
        return Response(content, **params)

    return service


app = create_app()
