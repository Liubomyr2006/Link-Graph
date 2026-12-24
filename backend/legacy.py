import json
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import unquote

from fastapi import HTTPException

from backend.evidence import MAX_FILE, metadata
from database import Store, root_path


def migrate(root, store):
    root = Path(root).resolve()
    old = root / "link_graph.db"
    report = []
    for path in [*sorted((root / "cases").glob("*.json")), root / "project.json"]:
        if not path.is_file():
            continue
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
            doc.setdefault("name", path.stem)
            nodes = {n["id"]: n for n in doc["nodes"]}
            doc["nodes"] = list(nodes.values())
            doc["edges"] = list(
                {
                    e["id"]: e
                    for e in doc["edges"]
                    if e["source"] in nodes
                    and e["target"] in nodes
                    and e["source"] != e["target"]
                }.values()
            )
            doc["notes"] = {
                k: v
                for k, v in doc.get("notes", {}).items()
                if k in nodes and isinstance(v, str)
            }
            doc.pop("updated_at", None)
            files = []
            missing = []
            for n in nodes.values():
                data = n.setdefault("data", {})
                data.pop("file_id", None)
                if (
                    n.get("type") == "link"
                    and not n["label"].lower().startswith(("http://", "https://"))
                    and not data.get("url")
                ):
                    n["type"] = "input"
                # In 1.0, all cases shared the evidence index. Only the node path identifies the file.
                original = data.pop("path", "")
                if not original.startswith("/evidence/"):
                    continue
                actual = (root / unquote(original[1:])).resolve()
                if (
                    not actual.is_relative_to(root / "evidence")
                    or not actual.is_file()
                    or actual.stat().st_size > MAX_FILE
                ):
                    missing.append(n["label"])
                    continue
                content = actual.read_bytes()
                meta = metadata(data.get("filename", actual.name), content)
                files.append((meta, content))
                data["file_id"] = meta["id"]
            if path.parent.name == "cases" and old.is_file():
                with closing(
                    sqlite3.connect(old.as_uri() + "?mode=ro", uri=True)
                ) as db:
                    doc["comments"] = [
                        dict(node_id=node, text=text, created=at)
                        for node, text, at in db.execute(
                            "SELECT node_id,text,created_at FROM comments WHERE case_id=?",
                            (path.stem,),
                        )
                    ]
            result = store.create(doc, "import", files, legacy=str(path))
            report.append((path.name, "imported" if result else "skipped", missing))
        except (
            ValueError,
            KeyError,
            AttributeError,
            OSError,
            sqlite3.Error,
            TypeError,
            HTTPException,
        ) as error:
            report.append((path.name, "error", str(error)))
    return report


if __name__ == "__main__":
    import sys

    for entry in migrate(sys.argv[1], Store(root_path())):
        print(entry)
