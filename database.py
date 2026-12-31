import hashlib
import json
import os
import sqlite3
from contextlib import closing, contextmanager
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

from backend import audit
from backend.models import Document
from backend.vault import Vault, seal, unseal


def now():
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def uid():
    return str(uuid4())


def root_path():
    root = (
        Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "LinkGraph"
    )
    return Path(os.environ.get("LINK_GRAPH_HOME", root))


class Store:
    def __init__(self, root):
        self.vault = Vault()
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.path = self.root / "linkgraph-v2.sqlite3"
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS cases(
                id TEXT PRIMARY KEY, rev INTEGER NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
                body TEXT NOT NULL, legacy TEXT UNIQUE);
            CREATE TABLE IF NOT EXISTS protection(
                cid TEXT PRIMARY KEY REFERENCES cases ON DELETE CASCADE,
                version INTEGER NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS history(
                cid TEXT REFERENCES cases ON DELETE CASCADE,
                rev INTEGER, at TEXT NOT NULL, action TEXT NOT NULL, body TEXT NOT NULL,
                PRIMARY KEY(cid,rev));
            CREATE TABLE IF NOT EXISTS audit(
                cid TEXT REFERENCES cases ON DELETE CASCADE, seq INTEGER, entry BLOB NOT NULL,
                hash TEXT NOT NULL, PRIMARY KEY(cid,seq));
            CREATE TABLE IF NOT EXISTS audit_heads(
                cid TEXT PRIMARY KEY REFERENCES cases ON DELETE CASCADE, seq INTEGER, hash TEXT);
            CREATE TABLE IF NOT EXISTS files(
                cid TEXT REFERENCES cases ON DELETE CASCADE, id TEXT, name TEXT, mime TEXT,
                sha TEXT, added TEXT, content BLOB NOT NULL, PRIMARY KEY(cid,id));
            """)
        if not (self.root / "backups" / self.daily_name()).exists():
            with self.db() as db:
                if db.execute("SELECT 1 FROM cases").fetchone():
                    self.backup(daily=True)

    @contextmanager
    def db(self, write=False):
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA secure_delete=ON")
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                yield db

    @staticmethod
    def daily_name():
        return f"daily-{now()[:10]}.sqlite3"

    def backup(self, daily=False):
        folder = self.root / "backups"
        folder.mkdir(exist_ok=True)
        dest = folder / (self.daily_name() if daily else f"manual-{uid()}.sqlite3")
        tmp = folder / uid()
        try:
            with (
                closing(sqlite3.connect(self.path)) as src,
                closing(sqlite3.connect(tmp)) as target,
            ):
                src.backup(target)
                if target.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                    raise OSError("Invalid backup")
            tmp.replace(dest)
        finally:
            tmp.unlink(missing_ok=True)
        if daily:
            for path in sorted(folder.glob("daily-*.sqlite3"))[:-7]:
                path.unlink(missing_ok=True)
        return dest

    def listing(self, q=""):
        with self.db() as db:
            rows = db.execute(
                """SELECT id,rev,created,updated,protection.cid AS protected,
                   CASE WHEN protection.cid IS NULL THEN body END AS body
                   FROM cases LEFT JOIN protection ON id=cid ORDER BY updated DESC"""
            )
            results = []
            for row in rows:
                if row["protected"]:
                    if not q:
                        results.append(
                            {
                                "id": row["id"],
                                "rev": row["rev"],
                                "created": row["created"],
                                "updated": row["updated"],
                                "protected": True,
                                "name": "",
                                "description": "",
                                "nodes": 0,
                                "edges": 0,
                                "files": 0,
                            }
                        )
                    continue
                if q.casefold() not in row["body"].casefold():
                    continue
                item = dict(row)
                item.pop("protected")
                doc = json.loads(item.pop("body"))
                results.append(
                    dict(
                        item,
                        name=doc["name"],
                        description=doc["description"],
                        nodes=len(doc["nodes"]),
                        edges=len(doc["edges"]),
                        files=len(self.refs(doc)),
                    )
                )
            return results

    @staticmethod
    def refs(doc):
        return {
            n["data"]["file_id"]
            for n in doc["nodes"]
            if n.get("data", {}).get("file_id")
        }

    def row(self, db, cid, rev=None):
        row = db.execute("SELECT * FROM cases WHERE id=?", (cid,)).fetchone()
        if not row:
            raise HTTPException(404, "case")
        key = self.vault.key(db, cid)
        if key and row["rev"]:
            row = dict(row)
            row["body"] = unseal(key, f"{cid}/current/{row['rev']}", row["body"])
        if rev is not None and row["rev"] != rev:
            raise HTTPException(409, "conflict")
        return row

    def view(self, db, cid):
        row = self.row(db, cid)
        doc = json.loads(row["body"])
        refs = self.refs(doc)
        key = self.vault.key(db, cid)
        files = []
        for f in db.execute(
            "SELECT id,name,mime,sha,added,length(content) AS size FROM files WHERE cid=?",
            (cid,),
        ):
            if f["id"] in refs:
                files.append(self.file_record(key, cid, f))
        timeline = [
            dict(h)
            for h in db.execute(
                "SELECT rev,at,action FROM history WHERE cid=? ORDER BY rev DESC",
                (cid,),
            )
        ]
        return {
            "id": cid,
            "rev": row["rev"],
            "created": row["created"],
            "updated": row["updated"],
            "protected": key is not None,
            "document": doc,
            "files": files,
            "timeline": timeline,
        }

    def get(self, cid):
        with self.db() as db:
            return self.view(db, cid)

    def write(self, db, cid, doc, action):
        doc = Document.model_validate(doc).model_dump(mode="json")
        for node in doc["nodes"]:
            node.setdefault("data", {})
        refs = self.refs(doc)
        if refs and not refs <= {
            f[0] for f in db.execute("SELECT id FROM files WHERE cid=?", (cid,))
        }:
            raise HTTPException(422, "file")
        body = json.dumps(doc, ensure_ascii=False, allow_nan=False)
        if len(body.encode()) > 25 * 1024**2:
            raise HTTPException(413, "size")
        current_row = self.row(db, cid)
        rev = current_row["rev"] + 1
        key = self.vault.key(db, cid)
        if key:
            current = seal(key, f"{cid}/current/{rev}", body.encode())
            history = seal(key, f"{cid}/history/{rev}", body.encode())
        else:
            current = history = body
        stamp = now()
        db.execute(
            "UPDATE cases SET body=?,rev=?,updated=? WHERE id=?",
            (current, rev, stamp, cid),
        )
        db.execute(
            "INSERT INTO history VALUES(?,?,?,?,?)", (cid, rev, stamp, action, history)
        )
        audit.append(
            db,
            key,
            cid,
            rev,
            action,
            audit.differences(json.loads(current_row["body"]), doc),
            body,
        )
        return self.view(db, cid)

    def record(self, cid, action, rev=None):
        with self.db(True) as db:
            row = self.row(db, cid, rev)
            audit.append(db, self.vault.key(db, cid), cid, row["rev"], action)

    def log(self, cid, offset):
        with self.db() as db:
            current = self.row(db, cid)
            return audit.verify(
                db, self.vault.key(db, cid), cid, current, offset=offset
            )

    def create(self, doc, action="create", files=(), legacy=None, password=None):
        with self.db(True) as db:
            if (
                legacy
                and db.execute(
                    "SELECT id FROM cases WHERE legacy IN (?,?)",
                    (legacy, self.legacy_id(legacy)),
                ).fetchone()
            ):
                return None
            cid = uid()
            db.execute(
                "INSERT INTO cases VALUES(?,0,?,?,?,?)",
                (cid, now(), now(), "{}", legacy),
            )
            if password is not None:
                _, token = self.vault.enable(db, cid, password)
            for meta, content in files:
                self.insert(db, cid, meta, content)
            result = self.write(db, cid, doc, action)
            if password is not None:
                result["session"] = token
            return result

    def update(self, cid, change):
        with self.db(True) as db:
            self.row(db, cid, change.rev)
            return self.write(db, cid, change.document.model_dump(), change.action)

    def restore(self, cid, old, rev):
        with self.db(True) as db:
            self.row(db, cid, rev)
            row = db.execute(
                "SELECT body FROM history WHERE cid=? AND rev=?", (cid, old)
            ).fetchone()
            if not row:
                raise HTTPException(404, "revision")
            key = self.vault.key(db, cid)
            body = unseal(key, f"{cid}/history/{old}", row[0]) if key else row[0]
            return self.write(db, cid, json.loads(body), "restore")

    def delete(self, cid, rev):
        with self.db(True) as db:
            self.row(db, cid, rev)
            db.execute("DELETE FROM cases WHERE id=?", (cid,))

        self.vault.forget(cid, all_sessions=True)

    @staticmethod
    def legacy_id(path):
        return "path:" + hashlib.sha256(path.encode()).hexdigest() if path else None

    def protect(self, cid, rev, password, current_password=None):
        with self.db(True) as db:
            row = self.row(db, cid, rev)
            old = self.vault.key(db, cid)
            if current_password is not None:
                if not old:
                    raise HTTPException(422, "invalid")
                self.vault.verify(db, cid, current_password)
                if current_password == password:
                    raise HTTPException(422, "invalid")
                db.execute("DELETE FROM protection WHERE cid=?", (cid,))
            elif old:
                raise HTTPException(409, "protected")
            key, token = self.vault.enable(db, cid, password)
            try:
                current = seal(
                    key,
                    f"{cid}/current/{rev}",
                    row["body"] if old else row["body"].encode(),
                )
                db.execute(
                    "UPDATE cases SET body=?,legacy=? WHERE id=?",
                    (
                        current,
                        row["legacy"] if old else self.legacy_id(row["legacy"]),
                        cid,
                    ),
                )
                for h in db.execute("SELECT rev,body FROM history WHERE cid=?", (cid,)):
                    purpose = f"{cid}/history/{h['rev']}"
                    plain = (
                        unseal(old, purpose, h["body"]) if old else h["body"].encode()
                    )
                    data = seal(key, purpose, plain)
                    db.execute(
                        "UPDATE history SET body=? WHERE cid=? AND rev=?",
                        (data, cid, h["rev"]),
                    )
                ids = db.execute("SELECT id FROM files WHERE cid=?", (cid,)).fetchall()
                for (fid,) in ids:
                    f = dict(
                        db.execute(
                            "SELECT * FROM files WHERE cid=? AND id=?", (cid, fid)
                        ).fetchone()
                    )
                    if old:
                        f = self.file_record(old, cid, f)
                    if hashlib.sha256(f["content"]).hexdigest() != f["sha"]:
                        raise HTTPException(409, "integrity")
                    meta, content = self.encrypt_file(key, cid, f, f["content"])
                    db.execute(
                        "UPDATE files SET name=?,mime='',sha='',added='',content=? WHERE cid=? AND id=?",
                        (meta, content, cid, fid),
                    )
                audit.rekey(db, cid, old, key)
                audit.append(db, key, cid, rev, "password" if old else "protect")
                result = dict(self.view(db, cid), session=token)
            except Exception:
                self.vault.forget(cid)
                raise

        self.vault.forget(cid, all_sessions=True, keep=token)
        return result

    def unlock(self, cid, password):
        with self.db(True) as db:
            token = self.vault.unlock(db, cid, password)
            try:
                view = self.view(db, cid)
                audit.append(db, self.vault.key(db, cid), cid, view["rev"], "unlock")
                return dict(view, session=token)
            except Exception:
                self.vault.forget(cid)
                raise

    @staticmethod
    def encrypt_file(key, cid, meta, content):
        prefix = f"{cid}/file/{meta['id']}"
        info = {k: meta[k] for k in ("name", "mime", "sha", "added")}
        info["size"] = len(content)
        return (
            seal(key, prefix + "/meta", json.dumps(info).encode()),
            seal(key, prefix + "/bytes", content),
        )

    @staticmethod
    def file_record(key, cid, row):
        info = dict(row)
        if key:
            prefix = f"{cid}/file/{info['id']}"
            info.update(json.loads(unseal(key, prefix + "/meta", info["name"])))
            if "content" in info:
                info["content"] = unseal(key, prefix + "/bytes", info["content"])
        return info

    def insert(self, db, cid, meta, content):
        key = self.vault.key(db, cid)
        meta = dict(meta, sha=hashlib.sha256(content).hexdigest())
        if key:
            name, content = self.encrypt_file(key, cid, meta, content)
            meta.update(name=name, mime="", sha="", added="")
        db.execute(
            "INSERT INTO files VALUES(?,?,?,?,?,?,?)",
            (
                cid,
                meta["id"],
                meta["name"],
                meta["mime"],
                meta["sha"],
                meta["added"],
                content,
            ),
        )

    def read_file(self, db, cid, fid):
        key = self.vault.key(db, cid)
        row = db.execute(
            "SELECT * FROM files WHERE cid=? AND id=?", (cid, fid)
        ).fetchone()
        if not row:
            raise HTTPException(404, "file")
        return self.file_record(key, cid, row)

    def file(self, cid, fid):
        with self.db() as db:
            if fid not in self.refs(json.loads(self.row(db, cid)["body"])):
                raise HTTPException(404, "file")
            return self.read_file(db, cid, fid)
