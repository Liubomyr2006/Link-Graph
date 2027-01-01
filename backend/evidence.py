import hashlib
import io
import json
import re
import zipfile
from pathlib import PurePosixPath
from uuid import UUID

from fastapi import HTTPException
from pydantic import ValidationError

from backend.models import Document
from database import now, uid

MAX_FILE = 25 * 1024**2
MAX_IMPORT = 256 * 1024**2


def metadata(name, content, fid=None, added=None):
    if len(content) > MAX_FILE:
        raise HTTPException(413, "size")
    name = "/".join(
        s[:180]
        for s in re.sub(r'[\x00-\x1f<>:"|?*]', "_", name.replace("\\", "/")).split("/")
        if s not in ("", ".", "..")
    )
    mime = "application/octet-stream"
    for sig, kind in [
        (b"\x89PNG\r\n\x1a\n", "image/png"),
        (b"\xff\xd8\xff", "image/jpeg"),
        (b"GIF8", "image/gif"),
        (b"%PDF-", "application/pdf"),
    ]:
        if content.startswith(sig):
            mime = kind
    return dict(
        id=str(UUID(fid)) if fid else uid(),
        name=name[:1024] or "file",
        mime=mime,
        added=added or now(),
    )


def attach(store, cid, rev, uploads, targets, source, folder):
    with store.db(True) as db:
        doc = json.loads(store.row(db, cid, rev)["body"])
        selected = [n for n in doc["nodes"] if n["id"] in targets]
        if len(selected) != len(targets):
            raise HTTPException(422, "target")
        anchor = (selected or doc["nodes"] or [{}])[-1].get("position") or {
            "x": 0,
            "y": 0,
        }

        def add(kind, label, parents, fid=None):
            nid = uid()
            doc["nodes"].append(
                dict(
                    id=nid,
                    label=label,
                    type=kind,
                    position={
                        "x": anchor["x"]
                        + 170 * (1 + int(bool(folder and fid)))
                        + 140 * (i % 5),
                        "y": anchor["y"] + 120 * (i // 5),
                    },
                    data=dict(file_id=fid, source=source, created=now()),
                )
            )
            for parent in parents:
                doc["edges"].append(
                    dict(
                        id=uid(),
                        source=parent,
                        target=nid,
                        label="",
                        caption="evidence",
                    )
                )
            return nid

        i = 0
        if folder:
            targets = [add("folder", folder, targets)]
        for i, (name, content) in enumerate(uploads):
            meta = metadata(name, content)
            store.insert(db, cid, meta, content)
            add(
                "image" if meta["mime"].startswith("image/") else "file",
                PurePosixPath(meta["name"]).name,
                targets,
                meta["id"],
            )
        return store.write(db, cid, doc, "evidence")


def archive(store, cid, rev, fp):
    with store.db() as db, zipfile.ZipFile(fp, "w", zipfile.ZIP_DEFLATED) as z:
        store.row(db, cid, rev)
        view = store.view(db, cid)
        z.writestr(
            "case.json", json.dumps(view, ensure_ascii=False, separators=(",", ":"))
        )
        for f in view["files"]:
            content = store.read_file(db, cid, f["id"])["content"]
            if hashlib.sha256(content).hexdigest() != f["sha"]:
                raise HTTPException(409, "integrity")
            z.writestr("evidence/" + f["id"], content)


def read_import(store, payload, password=None):
    try:
        files = []
        if payload.startswith(b"PK"):
            with zipfile.ZipFile(io.BytesIO(payload)) as z:
                if (
                    sum(f.file_size for f in z.infolist()) > MAX_IMPORT
                    or z.getinfo("case.json").file_size > MAX_FILE
                ):
                    raise HTTPException(413, "size")
                data = json.loads(z.read("case.json"))
                doc = Document.model_validate(data["document"]).model_dump()
                refs = store.refs(doc)
                for f in data["files"]:
                    fid = f["id"]
                    if (
                        fid not in refs
                        or z.getinfo("evidence/" + fid).file_size > MAX_FILE
                    ):
                        raise ValueError()
                    refs.remove(fid)
                    content = z.read("evidence/" + fid)
                    if hashlib.sha256(content).hexdigest() != f["sha"]:
                        raise HTTPException(422, "integrity")
                    files.append(
                        (metadata(f["name"], content, fid, f["added"]), content)
                    )
                if refs:
                    raise ValueError()
        else:
            if len(payload) > MAX_FILE:
                raise HTTPException(413, "size")
            doc = json.loads(payload)
            doc.setdefault("name", "Import")
            doc = Document.model_validate(doc).model_dump()
            for node in doc["nodes"]:
                node["data"]["file_id"] = None
        return store.create(doc, action="import", files=files, password=password)
    except (
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        RuntimeError,
        zipfile.BadZipFile,
        ValidationError,
        RecursionError,
    ) as exc:
        raise HTTPException(422, "invalid") from exc
