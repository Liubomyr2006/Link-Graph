import base64
import csv
import html
import io
import json
import math
import os
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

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


def diagram(doc):
    im = Image.new("RGB", (1440, 820), "#f3f6fc")
    draw = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, 17) if FONT else ImageFont.load_default(size=17)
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
        if edge["label"] and len(doc["edges"]) < 35 and math.dist(start, end) > 135:
            label = edge["label"].splitlines()[0][:16]
            draw.text(
                ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2),
                label,
                "#374563",
                font=font,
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
        draw.text((x, y + 24), n["label"][:20], "#1b2b4d", font=font, anchor="mt")
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


def redacted(view):
    # Rebuild from topology alone, so future free-text fields stay private by default.
    graph = view["document"]
    ids = {node["id"]: f"n{i}" for i, node in enumerate(graph["nodes"], 1)}
    safe = CaseDocument.model_validate(
        {
            "name": "Redacted graph",
            "nodes": [
                {"id": key, "type": "input", "label": f"Node {i}"}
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
        "updated": "Redacted",
        "rev": view["rev"],
    }


def sections(view):
    doc = view["document"]
    lookup = {n["id"]: n["label"] for n in doc["nodes"]}
    names = {x["id"]: x["name"] for x in doc.get("types", [])}
    connections = {
        e[
            "id"
        ]: f"{lookup[e['source']]} → {lookup[e['target']]} ({e['label'] or names.get(e['relation'], e['relation'])})"
        for e in doc["edges"]
    }
    yield (
        "Nodes",
        ["Name", "Type", "Group / tag", "Status", "Confidence", "Notes"],
        [
            [
                n["label"],
                names.get(n["type"], n["type"]),
                " / ".join(filter(None, [d["group"], d["tag"]])),
                d["status"],
                "" if d["confidence"] is None else str(d["confidence"]) + "%",
                doc["notes"].get(n["id"], ""),
            ]
            for n in doc["nodes"]
            for d in [n["data"]]
        ],
    )
    yield (
        "Connections",
        ["From", "Relation", "Label", "To", "Both ways"],
        [
            [
                lookup[e["source"]],
                names.get(e["relation"], e["relation"]),
                e["label"],
                lookup[e["target"]],
                "Yes" if e["bidirectional"] else "No",
            ]
            for e in doc["edges"]
        ],
    )
    yield (
        "Sources",
        ["Node", "Origin", "Added"],
        [
            [
                n["label"],
                n["data"]["source"]
                or n["data"]["url"]
                or (n["label"] if n["type"] in ["link", "repository"] else "Manual"),
                n["data"]["created"],
            ]
            for n in doc["nodes"]
        ],
    )
    yield (
        "Evidence",
        ["File", "Node", "Added", "SHA-256"],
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
        "Comments",
        ["Date", "Node", "Comment"],
        [
            [c["created"], lookup.get(c["node_id"], c["label"] or "Case"), c["text"]]
            for c in doc["comments"]
        ],
    )
    yield (
        "Revision history",
        ["Revision", "Time (UTC)", "Change"],
        [[str(t["rev"]), t["at"], t["action"]] for t in reversed(view["timeline"])],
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
            "Profiles",
            [
                "Node",
                "Name",
                "Aliases",
                "Contacts",
                "Organizations",
                "Places",
                "Documents",
                "Sources",
            ],
            profiles,
        )
    if doc.get("hypotheses"):
        events = {e["id"]: e["title"] for e in doc.get("events", [])}
        yield (
            "Hypotheses",
            ["Statement", "Status", "Notes"],
            [[h["title"], h["status"], h["note"]] for h in doc["hypotheses"]],
        )
        yield (
            "Evidence by hypothesis",
            ["Statement", "Assessment", "Fact", "Node", "Event"],
            [
                [
                    h["title"],
                    f["verdict"],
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
            "Events",
            [
                "UTC",
                "Event",
                "Place",
                "Coordinates",
                "Nodes",
                "Started",
                "Ended",
                "Notes",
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
            "Properties",
            ["Object", "Property", "Value"],
            [
                [lookup.get(x["id"], connections.get(x["id"])), k, v]
                for x in doc["nodes"] + doc["edges"]
                for k, v in x.get("properties", {}).items()
            ],
        )
    yield "Conclusions", ["Summary"], [[doc["conclusions"]]]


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


def report(view, fmt):
    doc = view["document"]
    title = doc["name"]
    info = f"Link Graph 0.3.0   /   {view['updated']}   /   v{view['rev']}"
    if fmt == "graphml":
        return graphml(doc)
    if fmt == "csv":
        s = io.StringIO()
        w = csv.writer(s)
        for label, head, rows in sections(view):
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
        return diagram(doc)
    buffer = io.BytesIO()
    picture = diagram(doc)
    if fmt == "html":
        body = f"""<!doctype html><meta charset="utf-8"><title>{html.escape(title)}</title>
        <style>body{{margin:5% auto;width:90%;max-width:1100px;font:15px system-ui;color:#172447;overflow-wrap:anywhere;white-space:pre-wrap}}
        img,table{{width:100%}}table{{border-collapse:collapse;table-layout:fixed}}th,td{{border:1px solid #d5deeb;text-align:left;padding:8px}}th{{background:#edf1fb}}</style>
        <small>{info}</small><h1>{html.escape(title)}</h1><p>{html.escape(doc["description"])}</p><img alt="Graph" src="data:image/png;base64,{base64.b64encode(picture).decode()}">"""
        for label, head, rows in sections(view):
            body += f"<h2>{label}</h2><table>"
            for i, row in enumerate([head, *rows]):
                tag = "td" if i else "th"
                body += (
                    "<tr>"
                    + "".join(f"<{tag}>{html.escape(v)}</{tag}>" for v in row)
                    + "</tr>"
                )
            body += "</table>"
        return body.encode()
    if fmt == "docx":
        from docx import Document
        from docx.shared import Inches

        word = Document()
        word.add_paragraph(info)
        word.add_heading(title, 0)
        word.add_paragraph(doc["description"])
        word.add_picture(io.BytesIO(picture), width=Inches(6))
        word.add_page_break()
        for label, head, rows in sections(view):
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
        from reportlab.pdfbase.ttfonts import TTFont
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

        def para(s, kind="Normal"):
            return Paragraph(html.escape(s).replace("\n", "<br/>"), styles[kind])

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
        for label, head, rows in sections(view):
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
