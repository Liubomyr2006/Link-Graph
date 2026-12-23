import hashlib
import json
import os
import sqlite3
from contextlib import closing, contextmanager
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

from backend.models import Document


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
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.path = self.root / "linkgraph-v2.sqlite3"
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS cases(
                id TEXT PRIMARY KEY, rev INTEGER NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
                body TEXT NOT NULL, legacy TEXT UNIQUE);
            CREATE TABLE IF NOT EXISTS history(
                cid TEXT REFERENCES cases ON DELETE CASCADE,
                rev INTEGER, at TEXT NOT NULL, action TEXT NOT NULL, body TEXT NOT NULL,
                PRIMARY KEY(cid,rev));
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
                "SELECT id,rev,created,updated,body FROM cases ORDER BY updated DESC"
            )
            results = []
            for row in rows:
                if q.casefold() not in row["body"].casefold():
                    continue
                item = dict(row)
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

    @staticmethod
    def row(db, cid, rev=None):
        row = db.execute("SELECT * FROM cases WHERE id=?", (cid,)).fetchone()
        if not row:
            raise HTTPException(404, "case")
        if rev is not None and row["rev"] != rev:
            raise HTTPException(409, "conflict")
        return row

    def view(self, db, cid):
        row = self.row(db, cid)
        doc = json.loads(row["body"])
        refs = self.refs(doc)
        files = [
            dict(f)
            for f in db.execute(
                "SELECT id,name,mime,sha,added,length(content) AS size FROM files WHERE cid=?",
                (cid,),
            )
            if f["id"] in refs
        ]
        timeline = [
            dict(h)
            for h in db.execute(
                "SELECT rev,at,action FROM history WHERE cid=? ORDER BY rev DESC",
                (cid,),
            )
        ]
        return dict(
            id=cid,
            rev=row["rev"],
            created=row["created"],
            updated=row["updated"],
            document=doc,
            files=files,
            timeline=timeline,
        )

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
        rev = self.row(db, cid)["rev"] + 1
        stamp = now()
        db.execute(
            "UPDATE cases SET body=?,rev=?,updated=? WHERE id=?",
            (body, rev, stamp, cid),
        )
        db.execute(
            "INSERT INTO history VALUES(?,?,?,?,?)", (cid, rev, stamp, action, body)
        )
        return self.view(db, cid)

    def create(self, doc, action="create", files=(), legacy=None):
        with self.db(True) as db:
            if (
                legacy
                and db.execute(
                    "SELECT id FROM cases WHERE legacy=?", (legacy,)
                ).fetchone()
            ):
                return None
            cid = uid()
            db.execute(
                "INSERT INTO cases VALUES(?,0,?,?,?,?)",
                (cid, now(), now(), "{}", legacy),
            )
            for meta, content in files:
                self.insert(db, cid, meta, content)
            return self.write(db, cid, doc, action)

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
            return self.write(db, cid, json.loads(row[0]), "restore")

    def delete(self, cid, rev):
        with self.db(True) as db:
            self.row(db, cid, rev)
            db.execute("DELETE FROM cases WHERE id=?", (cid,))

    @staticmethod
    def insert(db, cid, meta, content):
        db.execute(
            "INSERT INTO files VALUES(?,?,?,?,?,?,?)",
            (
                cid,
                meta["id"],
                meta["name"],
                meta["mime"],
                hashlib.sha256(content).hexdigest(),
                meta["added"],
                content,
            ),
        )

    def file(self, cid, fid):
        with self.db() as db:
            if fid not in self.refs(json.loads(self.row(db, cid)["body"])):
                raise HTTPException(404, "file")
            row = db.execute(
                "SELECT * FROM files WHERE cid=? AND id=?", (cid, fid)
            ).fetchone()
            if not row:
                raise HTTPException(404, "file")
            return dict(row)
