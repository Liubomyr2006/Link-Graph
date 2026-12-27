import io
import os
import zipfile

from fastapi import HTTPException

from backend import evidence
from backend.vault import derive, seal, unseal

CASE = b"LGCASE\x01"
BACKUP = b"LGBACKUP\x01"


def encrypt(kind, password, plain):
    if len(plain) > evidence.MAX_IMPORT:
        raise HTTPException(413, "size")
    salt = os.urandom(16)
    return kind + salt + seal(derive(password, salt), kind.hex(), plain)


def decrypt(kind, password, data):
    if len(data) > evidence.MAX_IMPORT + 64:
        raise HTTPException(413, "size")
    if not data.startswith(kind) or len(data) < len(kind) + 44:
        raise HTTPException(422, "invalid")
    offset = len(kind)
    key = derive(password, data[offset : offset + 16])
    try:
        return unseal(key, kind.hex(), data[offset + 16 :])
    except HTTPException as error:
        raise HTTPException(422, "archive") from error


def pack_case(store, cid, rev, password):
    buffer = io.BytesIO()
    with store.db() as db:
        store.row(db, cid, rev)
        size = db.execute(
            "SELECT coalesce(sum(length(content)),0) FROM files WHERE cid=?", (cid,)
        ).fetchone()[0]
        if size > evidence.MAX_IMPORT:
            if (
                sum(f["size"] for f in store.view(db, cid)["files"])
                > evidence.MAX_IMPORT
            ):
                raise HTTPException(413, "size")
    evidence.archive(store, cid, rev, buffer)
    with zipfile.ZipFile(buffer) as archive:
        if (
            sum(f.file_size for f in archive.infolist()) > evidence.MAX_IMPORT
            or archive.getinfo("case.json").file_size > evidence.MAX_FILE
        ):
            raise HTTPException(413, "size")
    return encrypt(CASE, password, buffer.getvalue())


def pack_database(store, password):
    with store.db() as db:
        if (
            db.execute("PRAGMA page_count").fetchone()[0]
            * db.execute("PRAGMA page_size").fetchone()[0]
            > evidence.MAX_IMPORT
        ):
            raise HTTPException(413, "size")
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise HTTPException(409, "integrity")
        data = db.serialize()
    return encrypt(BACKUP, password, data)
