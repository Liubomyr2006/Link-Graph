import base64
import csv
import html
import io
import json
import math
import os
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from backend.locales import messages
from backend.models import Document as CaseDocument

FONT = next(
    (
        str(p)
        for p in (
            Path(os.getenv("WINDIR", "C:/Windows")) / "Fonts/arial.ttf",
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/System/Library/Fonts/Supplemental/Arial.ttf"),
        )
        if p.exists()
    ),
    None,
)


HAN = re.compile(r"[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+")
FONTS = Path(os.getenv("WINDIR", "C:/Windows")) / "Fonts"
CHINESE = next(
    (
        p
        for p in (
            FONTS / "msyh.ttc",
            FONTS / "simsun.ttc",
            Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
            Path("/System/Library/Fonts/PingFang.ttc"),
        )
        if p.exists()
    ),
    None,
)


def edge_text(edge, t):
    if edge.get("caption") == "mention":
        parts = edge["label"].split(" · ", 2)
        if len(parts) == 3:
            kind, where, value = parts
            if kind in {"ip", "iban"}:
                kind = kind.upper()
            elif kind in {
                "email",
                "domain",
                "company",
                "person",
                "registration",
                "address",
                "date",
                "phone",
            }:
                kind = t[kind]
            where = re.sub(r"^p\.(\d+)", lambda m: t["page"] + " " + m[1], where)
            where = re.sub(r"^L(\d+)$", lambda m: t["line"] + " " + m[1], where)
            return " · ".join((kind, where, value))
        return edge["label"]
    return edge["label"] or t.get(edge.get("caption"), "")


def diagram(doc, lang="en"):
    t = messages(lang)
    im = Image.new("RGB", (1440, 820), "#f3f6fc")
    draw = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, 17) if FONT else ImageFont.load_default(size=17)
    chinese = None
    if CHINESE:
        try:
            chinese = ImageFont.truetype(
                str(CHINESE), 17, index=2 if CHINESE.name.startswith("Noto") else 0
            )
        except OSError:
            pass

    def face(text):
        return chinese if chinese and HAN.search(text) else font

    coords = {}
    for i, n in enumerate(doc["nodes"]):
        angle = i * math.tau / len(doc["nodes"])
        p = n.get("position") or dict(x=math.cos(angle) * 400, y=math.sin(angle) * 300)
        coords[n["id"]] = p["x"], p["y"]
    if coords:
        xs, ys = zip(*coords.values())
        scale = min(1180 / max(1, max(xs) - min(xs)), 670 / max(1, max(ys) - min(ys)))
        cx = (max(xs) + min(xs)) / 2
        cy = (max(ys) + min(ys)) / 2
        coords = {
            k: (
                720 + (x - cx) * scale,
                400 + (y - cy) * scale,
            )
            for k, (x, y) in coords.items()
        }
    palette = {x["id"]: x["color"] for x in doc.get("types", [])}
    for edge in doc["edges"]:
        start, end = coords[edge["source"]], coords[edge["target"]]
        color = {
            "related": "#8298b8",
            "owns": "#8a6fc4",
            "supports": "#1d997c",
            "contradicts": "#ce4c5d",
            "possible": "#c88a29",
        }.get(edge["relation"], palette.get(edge["relation"], "#8298b8"))
        draw.line([start, end], color, 3)
        caption = edge_text(edge, t)
        if caption and len(doc["edges"]) < 35 and math.dist(start, end) > 135:
            label = caption.splitlines()[0][:16]
            draw.text(
                ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2),
                label,
                "#374563",
                font=face(label),
                anchor="mm",
                stroke_width=3,
                stroke_fill="#f3f6fc",
            )
        for (x, y), (a, b) in [(end, start), (start, end)][
            : 1 + int(edge["bidirectional"])
        ]:
            theta = math.atan2(b - y, a - x)
            draw.polygon(
                [
                    (x + r * math.cos(theta + t), y + r * math.sin(theta + t))
                    for r, t in ((16, 0), (31, 0.22), (31, -0.22))
                ],
                color,
            )
    for n in doc["nodes"]:
        x, y = coords[n["id"]]
        draw.ellipse((x - 17, y - 17, x + 17, y + 17), n["data"]["color"], "white", 3)
        draw.text(
            (x, y + 24), n["label"][:20], "#1b2b4d", font=face(n["label"]), anchor="mt"
        )
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


def redacted(view, lang="en"):
    t = messages(lang)
    graph = view["document"]
    ids = {node["id"]: f"n{i}" for i, node in enumerate(graph["nodes"], 1)}
    safe = CaseDocument.model_validate(
        {
            "name": t["redactedGraph"],
            "nodes": [
                {"id": key, "type": "input", "label": f"{t['nodeKind']} {i}"}
                for i, key in enumerate(ids.values(), 1)
            ],
            "edges": [
                {
                    "id": f"e{i}",
                    "source": ids[e["source"]],
                    "target": ids[e["target"]],
                    "bidirectional": e["bidirectional"],
                    "label": "",
                }
                for i, e in enumerate(graph["edges"], 1)
            ],
        }
    )
    return {
        "document": safe.model_dump(),
        "files": [],
        "timeline": [],
        "updated": t["redacted"],
        "rev": view["rev"],
    }


def sections(view, lang="en"):
    t = messages(lang)

    def action(code):
        return t.get("action." + code, t.get(code, code))

    def kind(code):
        return names.get(code, t.get("url" if code == "link" else code, code))

    doc = view["document"]
    lookup = {n["id"]: n["label"] for n in doc["nodes"]}
    names = {x["id"]: x["name"] for x in doc.get("types", [])}
    connections = {
        e[
            "id"
        ]: f"{lookup[e['source']]} → {lookup[e['target']]} ({edge_text(e, t) or kind(e['relation'])})"
        for e in doc["edges"]
    }
    yield (
        t["nodes"],
        [
            t["reportName"],
            t["type"],
            t["reportGroup"],
            t["status"],
            t["reportConfidence"],
            t["notes"],
        ],
        [
            [
                n["label"],
                kind(n["type"]),
                " / ".join(filter(None, [d["group"], d["tag"]])),
                t[d["status"]]
                if d["status"] in {"newStatus", "verified", "suspicious", "resolved"}
                else d["status"],
                "" if d["confidence"] is None else str(d["confidence"]) + "%",
                doc["notes"].get(n["id"], ""),
            ]
            for n in doc["nodes"]
            for d in [n["data"]]
        ],
    )
    yield (
        t["edges"],
        [t["reportFrom"], t["relation"], t["label"], t["reportTo"], t["bothWays"]],
        [
            [
                lookup[e["source"]],
                kind(e["relation"]),
                edge_text(e, t),
                lookup[e["target"]],
                t["yes"] if e["bidirectional"] else t["no"],
            ]
            for e in doc["edges"]
        ],
    )
    yield (
        t["sources"],
        [t["nodeKind"], t["origin"], t["added"]],
        [
            [
                n["label"],
                n["data"]["source"]
                or n["data"]["url"]
                or (n["label"] if n["type"] in ["link", "repository"] else t["manual"]),
                n["data"]["created"],
            ]
            for n in doc["nodes"]
        ],
    )
    yield (
        t["evidence"],
        [t["file"], t["nodeKind"], t["added"], "SHA-256"],
        [
            [
                f["name"],
                ", ".join(
                    n["label"] for n in doc["nodes"] if n["data"]["file_id"] == f["id"]
                ),
                f["added"],
                f["sha"],
            ]
            for f in view["files"]
        ],
    )
    yield (
        t["comments"],
        [t["date"], t["nodeKind"], t["comment"]],
        [
            [c["created"], lookup.get(c["node_id"], c["label"] or t["case"]), c["text"]]
            for c in doc["comments"]
        ],
    )
    yield (
        t["timeline"],
        [t["revision"], t["timeUtc"], t["change"]],
        [
            [str(row["rev"]), row["at"], action(row["action"])]
            for row in reversed(view["timeline"])
        ],
    )
    profiles = []
    for node in doc["nodes"]:
        profile = node.get("profile")
        if not profile:
            continue
        profiles.append(
            [
                node["label"],
                profile["full_name"],
                ", ".join(profile["aliases"]),
                ", ".join(profile["contacts"]),
                ", ".join(
                    profile["organizations"]
                    + [lookup[n] for n in profile["organization_ids"]]
                ),
                ", ".join(profile["places"]),
                ", ".join(lookup[n] for n in profile["documents"]),
                ", ".join(profile["sources"]),
            ]
        )
    if profiles:
        yield (
            t["profiles"],
            [
                t["nodeKind"],
                t["reportName"],
                t["aliases"],
                t["contacts"],
                t["organizations"],
                t["places"],
                t["documents"],
                t["sources"],
            ],
            profiles,
        )
    if doc.get("hypotheses"):
        events = {e["id"]: e["title"] for e in doc.get("events", [])}
        yield (
            t["hypotheses"],
            [t["statement"], t["status"], t["notes"]],
            [[h["title"], t[h["status"]], h["note"]] for h in doc["hypotheses"]],
        )
        yield (
            t["hypothesisEvidence"],
            [
                t["statement"],
                t["verdict"],
                t["fact"],
                t["nodeKind"],
                t["evidenceEvent"],
            ],
            [
                [
                    h["title"],
                    t["needsCheck" if f["verdict"] == "pending" else f["verdict"]],
                    f["text"],
                    lookup.get(f["node_id"], ""),
                    events.get(f["event_id"], ""),
                ]
                for h in doc["hypotheses"]
                for f in h["facts"]
            ],
        )
    if doc.get("events"):
        yield (
            t["events"],
            [
                "UTC",
                t["evidenceEvent"],
                t["location"],
                t["coordinates"],
                t["nodes"],
                t["starts"],
                t["ends"],
                t["notes"],
            ],
            [
                [
                    e["at"].replace("T", " "),
                    e["title"],
                    e["place"],
                    f"{e['lat']}, {e['lon']}" if e["lat"] is not None else "",
                    ", ".join(lookup[n] for n in e["nodes"]),
                    ", ".join(connections[n] for n in e["starts"]),
                    ", ".join(connections[n] for n in e["ends"]),
                    e["note"],
                ]
                for e in sorted(doc["events"], key=lambda item: item["at"])
            ],
        )
    if names:
        yield (
            t["properties"],
            [t["object"], t["property"], t["value"]],
            [
                [lookup.get(x["id"], connections.get(x["id"])), k, v]
                for x in doc["nodes"] + doc["edges"]
                for k, v in x.get("properties", {}).items()
            ],
        )
    yield t["conclusions"], [t["summary"]], [[doc["conclusions"]]]


def graphml(doc):
    root = ET.Element("graphml", xmlns="http://graphml.graphdrawing.org/xmlns")
    for key in (
        "label",
        "type",
        "note",
        "source",
        "confidence",
        "group",
        "tag",
        "status",
        "relation",
        "bidirectional",
        "properties",
        "id",
        "x",
        "y",
    ):
        ET.SubElement(
            root,
            "key",
            {"id": key, "for": "all", "attr.name": key, "attr.type": "string"},
        )
    graph = ET.SubElement(root, "graph", edgedefault="directed")
    ids = {node["id"]: f"n{i}" for i, node in enumerate(doc["nodes"])}

    def fields(element, values):
        for k, v in values.items():
            if v is not None:
                ET.SubElement(element, "data", key=k).text = str(v)

    names = {x["id"]: x["name"] for x in doc.get("types", [])}
    for n in doc["nodes"]:
        el = ET.SubElement(graph, "node", id=ids[n["id"]])
        fields(
            el,
            dict(
                id=n["id"],
                label=n["label"],
                type=names.get(n["type"], n["type"]),
                properties=json.dumps(n.get("properties", {}), ensure_ascii=False),
                note=doc["notes"].get(n["id"], ""),
                **(n["position"] or {}),
                **{
                    k: n["data"][k]
                    for k in ("source", "confidence", "group", "tag", "status")
                },
            ),
        )
    for i, e in enumerate(doc["edges"]):
        el = ET.SubElement(
            graph, "edge", id=f"e{i}", source=ids[e["source"]], target=ids[e["target"]]
        )
        fields(
            el,
            dict(
                id=e["id"],
                label=e["label"],
                relation=names.get(e["relation"], e["relation"]),
                bidirectional=e["bidirectional"],
                properties=json.dumps(e.get("properties", {}), ensure_ascii=False),
            ),
        )
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def report(view, fmt, lang="en"):
    t = messages(lang)
    doc = view["document"]
    title = doc["name"]
    info = f"Link Graph 0.4.1   /   {view['updated']}   /   v{view['rev']}"
    if fmt == "graphml":
        return graphml(
            {**doc, "edges": [{**e, "label": edge_text(e, t)} for e in doc["edges"]]}
        )
    if fmt == "csv":
        s = io.StringIO()
        w = csv.writer(s)
        for label, head, rows in sections(view, lang):
            w.writerow([label])
            w.writerow(head)
            for row in rows:
                w.writerow(
                    [
                        "'" + v if v.lstrip().startswith(("=", "+", "-", "@")) else v
                        for v in row
                    ]
                )
            w.writerow([])
        return s.getvalue().encode("utf-8-sig")
    if fmt == "png":
        return diagram(doc, lang)
    buffer = io.BytesIO()
    picture = diagram(doc, lang)
    if fmt == "html":
        body = f"""<!doctype html><html lang="{lang}"><meta charset="utf-8"><title>{html.escape(title)}</title>
        <style>body{{margin:5% auto;width:90%;max-width:1100px;font:15px system-ui;color:#172447;overflow-wrap:anywhere;white-space:pre-wrap}}
        img,table{{width:100%}}table{{border-collapse:collapse;table-layout:fixed}}th,td{{border:1px solid #d5deeb;text-align:left;padding:8px}}th{{background:#edf1fb}}</style>
        <small>{info}</small><h1>{html.escape(title)}</h1><p>{html.escape(doc["description"])}</p><img alt="{t["graphView"]}" src="data:image/png;base64,{base64.b64encode(picture).decode()}">"""
        for label, head, rows in sections(view, lang):
            body += f"<h2>{label}</h2><table>"
            for i, row in enumerate([head, *rows]):
                tag = "td" if i else "th"
                body += (
                    "<tr>"
                    + "".join(f"<{tag}>{html.escape(v)}</{tag}>" for v in row)
                    + "</tr>"
                )
            body += "</table>"
        return (body + "</html>").encode()
    if fmt == "docx":
        from docx import Document
        from docx.shared import Inches

        word = Document()
        word.add_paragraph(info)
        word.add_heading(title, 0)
        word.add_paragraph(doc["description"])
        word.add_picture(io.BytesIO(picture), width=Inches(6))
        word.add_page_break()
        for label, head, rows in sections(view, lang):
            word.add_heading(label, 1)
            table = word.add_table(rows=0, cols=len(head))
            table.style = "Light Shading Accent 1"
            for row in [head, *rows]:
                for cell, value in zip(table.add_row().cells, row):
                    cell.text = value
        word.save(buffer)
    else:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.cidfonts import UnicodeCIDFont
        from reportlab.pdfbase.ttfonts import TTFError, TTFont
        from reportlab.platypus import Image as Figure
        from reportlab.platypus import (
            LongTable,
            PageBreak,
            Paragraph,
            SimpleDocTemplate,
        )

        styles = getSampleStyleSheet()
        if FONT:
            pdfmetrics.registerFont(TTFont("Graph", FONT))
            for style in styles.byName.values():
                style.fontName = "Graph"

        chinese = "STSong-Light"
        if CHINESE and CHINESE.parent == FONTS:
            try:
                pdfmetrics.registerFont(TTFont("GraphCN", str(CHINESE), subfontIndex=0))
                chinese = "GraphCN"
            except TTFError:
                pass
        if chinese == "STSong-Light":
            pdfmetrics.registerFont(UnicodeCIDFont(chinese))
        if lang == "zh":
            for style in styles.byName.values():
                style.wordWrap = "CJK"

        def para(s, kind="Normal"):
            text = html.escape(s).replace("\n", "<br/>")
            text = HAN.sub(lambda m: f'<font name="{chinese}">{m[0]}</font>', text)
            return Paragraph(text, styles[kind])

        pdf = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            leftMargin=40,
            rightMargin=40,
            topMargin=45,
            bottomMargin=45,
            title=title,
        )
        story = [
            para(info),
            para(title, "Title"),
            para(doc["description"]),
            Figure(io.BytesIO(picture), 500, 285),
            PageBreak(),
        ]
        for label, head, rows in sections(view, lang):
            story.append(para(label, "Heading2"))
            table = LongTable(
                [[para(v) for v in row] for row in [head, *rows]],
                repeatRows=1,
                splitInRow=1,
                colWidths=[500 / len(head)] * len(head),
                style=[
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dce6fc")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("GRID", (0, 0), (-1, -1), 0.3, colors.lightgrey),
                ],
            )
            story.append(table)
        pdf.build(story)
    return buffer.getvalue()
