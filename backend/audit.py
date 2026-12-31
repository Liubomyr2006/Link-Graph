import getpass
import hashlib
import json
from datetime import UTC, datetime

from fastapi import HTTPException

from backend.vault import seal, unseal


def digest(data):
    return hashlib.sha256(
        data if isinstance(data, bytes) else data.encode()
    ).hexdigest()


def differences(before, after):
    changes = []
    for field in sorted(before.keys() | after.keys()):
        old, new = before.get(field), after.get(field)
        if old == new or (old is None and not new):
            continue
        if field in {
            "nodes",
            "edges",
            "events",
            "hypotheses",
            "claims",
            "roles",
            "transfers",
            "types",
        }:
            a, b = ({r["id"]: r for r in rows or []} for rows in (old, new))
        elif field in {"notes", "scans"}:
            a, b = old or {}, new or {}
        else:
            changes.append(field)
            continue
        for ident in sorted(a.keys() | b.keys()):
            if a.get(ident) == b.get(ident):
                continue
            row = b.get(ident) or a.get(ident)
            label = (
                row.get("label") or row.get("title") if isinstance(row, dict) else None
            )
            name = f"{field} / {(label or '')[:80]} [{ident}]"
            if ident not in b or ident not in a:
                changes.append(("+ " if ident in b else "− ") + name)
            elif isinstance(row, dict):
                paths = []
                for k in sorted(a[ident].keys() | b[ident].keys()):
                    x, y = a[ident].get(k), b[ident].get(k)
                    if x == y:
                        continue
                    if k in {"profile", "properties", "data"}:
                        paths.extend(
                            k + "." + p
                            for p in sorted((x or {}).keys() | (y or {}).keys())
                            if (x or {}).get(p) != (y or {}).get(p)
                        )
                    else:
                        paths.append(k)
                changes.append(name + " · " + ", ".join(paths))
            else:
                changes.append(name)
    return changes


def read(key, cid, n, content):
    return unseal(key, f"{cid}/audit/{n}", content) if key else content


def encode(key, cid, n, data):
    return seal(key, f"{cid}/audit/{n}", data) if key else data


def append(db, key, cid, rev, action, changes=(), body=None):
    prev = db.execute(
        "SELECT seq,hash FROM audit WHERE cid=? ORDER BY seq DESC LIMIT 1", (cid,)
    ).fetchone()
    head = db.execute("SELECT seq,hash FROM audit_heads WHERE cid=?", (cid,)).fetchone()
    if prev != head:
        raise HTTPException(409, "integrity")
    n, h = (prev[0] + 1, prev[1]) if prev else (1, "")
    try:
        actor = getpass.getuser()
    except (OSError, KeyError):
        actor = "local"
    data = json.dumps(
        dict(
            seq=n,
            case=cid,
            previous=h,
            at=datetime.now(UTC).isoformat(timespec="milliseconds"),
            actor=actor,
            rev=rev,
            action=action,
            changes=changes,
            snapshot=digest(body) if body else "",
        ),
        ensure_ascii=False,
    ).encode()
    db.execute(
        "INSERT INTO audit VALUES(?,?,?,?)",
        (cid, n, encode(key, cid, n, data), digest(data)),
    )
    db.execute(
        "INSERT OR REPLACE INTO audit_heads VALUES(?,?,?)", (cid, n, digest(data))
    )


def verify(db, key, cid, current, limit=100, offset=0):
    head = db.execute("SELECT seq,hash FROM audit_heads WHERE cid=?", (cid,)).fetchone()
    n = 0
    prev = ""
    rows = []
    latest = None
    for index, data, h in db.execute(
        "SELECT seq,entry,hash FROM audit WHERE cid=? ORDER BY seq", (cid,)
    ):
        n += 1
        raw = read(key, cid, n, data)
        if digest(raw) != h or n != index:
            raise HTTPException(409, "integrity")
        record = json.loads(raw)
        if record["seq"] != n or record["case"] != cid or record["previous"] != prev:
            raise HTTPException(409, "integrity")
        prev = h
        if record["snapshot"]:
            rev = record["rev"]
            history = db.execute(
                "SELECT body FROM history WHERE cid=? AND rev=?", (cid, rev)
            ).fetchone()
            if (
                not history
                or digest(
                    unseal(key, f"{cid}/history/{rev}", history[0])
                    if key
                    else history[0]
                )
                != record["snapshot"]
            ):
                raise HTTPException(409, "integrity")
            latest = record
        if head and offset <= head[0] - n < offset + limit:
            rows.append(record)
    if (head or n) and (not head or tuple(head) != (n, prev)):
        raise HTTPException(409, "integrity")
    if latest and (
        latest["rev"] != current["rev"] or latest["snapshot"] != digest(current["body"])
    ):
        raise HTTPException(409, "integrity")
    return {"count": n, "hash": prev, "rows": rows[::-1]}


def rekey(db, cid, old, key):
    for n, data in db.execute("SELECT seq,entry FROM audit WHERE cid=?", (cid,)):
        db.execute(
            "UPDATE audit SET entry=? WHERE cid=? AND seq=?",
            (encode(key, cid, n, read(old, cid, n, data)), cid, n),
        )
