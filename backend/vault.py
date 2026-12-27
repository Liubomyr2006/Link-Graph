import os
import secrets
import threading
import time
from contextvars import ContextVar

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
from fastapi import HTTPException

session = ContextVar("case_session", default="")
TTL = 30 * 60
_kdf_slots = threading.BoundedSemaphore(2)


def derive(password, salt):
    if not _kdf_slots.acquire(blocking=False):
        raise HTTPException(429, "busy")
    try:
        # Format 1 uses the memory-constrained profile from RFC 9106.
        kdf = Argon2id(salt=salt, length=32, iterations=3, lanes=4, memory_cost=65536)
        return AESGCM(kdf.derive(password.encode("utf-8")))
    finally:
        _kdf_slots.release()


def seal(key, purpose, data):
    nonce = os.urandom(12)
    return nonce + key.encrypt(nonce, data, purpose.encode())


def unseal(key, purpose, blob):
    try:
        return key.decrypt(blob[:12], blob[12:], purpose.encode())
    except (InvalidTag, ValueError, TypeError):
        raise HTTPException(409, "integrity") from None


class Vault:
    def __init__(self):
        self._keys = {}
        self._timer = None
        self._lock = threading.Lock()

    def remember(self, cid, key, salt):
        token = secrets.token_urlsafe(32)
        with self._lock:
            self._keys[token] = (cid, key, time.monotonic() + TTL, salt)
            if not self._timer:
                self._schedule()
        session.set(token)
        return token

    def _schedule(self):
        self._timer = threading.Timer(60, self._prune)
        self._timer.daemon = True
        self._timer.start()

    def _prune(self):
        with self._lock:
            now = time.monotonic()
            self._keys = {t: v for t, v in self._keys.items() if v[2] > now}
            self._timer = None
            if self._keys:
                self._schedule()

    def forget(self, cid, all_sessions=False, keep=None):
        with self._lock:
            for token, (owner, _, _, _) in list(self._keys.items()):
                if (
                    token != keep
                    and owner == cid
                    and (all_sessions or token == session.get())
                ):
                    del self._keys[token]

    def key(self, db, cid):
        row = db.execute("SELECT salt FROM protection WHERE cid=?", (cid,)).fetchone()
        if not row:
            return None
        with self._lock:
            token = session.get()
            record = self._keys.get(token)
            now = time.monotonic()
            if (
                not record
                or record[0] != cid
                or record[2] <= now
                or record[3] != row[0]
            ):
                raise HTTPException(423, "locked")
            self._keys[token] = (cid, record[1], now + TTL, row[0])
            return record[1]

    def enable(self, db, cid, password):
        salt = os.urandom(16)
        key = derive(password, salt)
        check = seal(key, f"{cid}/check", b"LinkGraph")
        db.execute("INSERT INTO protection VALUES(?,1,?,?)", (cid, salt, check))
        return key, self.remember(cid, key, salt)

    def verify(self, db, cid, password):
        row = db.execute("SELECT * FROM protection WHERE cid=?", (cid,)).fetchone()
        if not row or row["version"] != 1:
            raise HTTPException(404, "case")
        key = derive(password, row["salt"])
        try:
            unseal(key, f"{cid}/check", row["verifier"])
        except HTTPException:
            raise HTTPException(403, "password") from None
        return key, row["salt"]

    def unlock(self, db, cid, password):
        key, salt = self.verify(db, cid, password)
        return self.remember(cid, key, salt)
