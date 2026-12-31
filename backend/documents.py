import hashlib
import io
import ipaddress
import re
import zipfile
from datetime import UTC, datetime, timedelta, timezone

from defusedxml.ElementTree import fromstring
from openpyxl import load_workbook
from PIL import Image, ImageOps
from pypdf import PdfReader

from backend.records import Mention, Scan

PATTERNS = {
    "email": r"(?<![\w.+-])[\w.+-]{1,64}@[\w.-]{1,180}\.[a-zA-Z]{2,24}\b",
    "domain": r"(?<![\w.@-])(?:[a-zA-Z0-9][a-zA-Z0-9-]{0,62}\.){1,8}[a-zA-Z]{2,24}\b",
    "ip": r"(?<![\w.:])(?:\d{1,3}\.){3}\d{1,3}\b|(?<![\w:])(?:[a-fA-F0-9]{0,4}:){2,7}[a-fA-F0-9]{0,4}(?![\w:])",
    "iban": r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b",
    "date": r"(?<!\d)\d{4}年\d{1,2}月\d{1,2}日|\b(?:\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[-./]\d{1,2}[-./]\d{4})\b",
    "phone": r"(?<![\d+])1[3-9]\d{9}(?!\d)|(?<![\w-])(?:\+|00|0)\d(?:[ ()-]{0,3}\d){7,13}\b",
    "registration": r"(?i)\b(?:统一社会信用代码|注册号|инн|огрн|єдрпоу|едрпоу|company (?:no\.?|number)|HR[AB]|SIREN|registration (?:no\.?|number))\s*[:：№#-]?\s*([A-Z0-9-]{4,24})\b",
    "company": r'\b(?:ООО|АО|ОАО|ЗАО|ИП|ТОВ|ФОП|АТ|ПП|ПАТ|ПрАТ|LLC|Ltd)\s+[«"“]?[^";,\n»”]{2,80}|(?:\b[A-ZА-ЯІЇЄҐÄÖÜ][\w&.-]*[ \t]+){1,5}(?:GmbH|AG|LLC|Ltd|Inc|SARL|SAS|PLC)\b|[\u3400-\u9fffA-Za-z0-9]{2,60}有限公司',
    "person": r"(?<=姓名：)[\u3400-\u9fff·]{2,8}|(?<=姓名:)[\u3400-\u9fff·]{2,8}|\b(?:[A-ZА-ЯІЇЄҐÄÖÜÉ][a-zа-яіїєґà-ÿ’'-]{1,32}|[A-ZА-ЯІЇЄҐ]\.)[ \t]+[A-ZА-ЯІЇЄҐÄÖÜÉ][a-zа-яіїєґà-ÿ’'-]{1,32}(?:[ \t]+[A-ZА-ЯІЇЄҐ][a-zа-яіїєґ’'-]{1,32})?\b",
    "address": r"(?i)(?:地址\s*[:：]\s*[^；;\n]{3,110}|\b(?:address|адреса|адрес|улица|ул\.|adresse|вул\.?|вулиця|проспект|street|rue)\s*[: ]\s*[^;\n]{3,110}|\b[\wäöüß-]+(?:straße|strasse|weg|platz)\s+\d+\w?|\b\d+ [\w .-]{2,50} (?:street|road|avenue|lane)\b)",
}


def extract(text, where, fields):
    rules = list(PATTERNS.items()) + [
        (name, re.escape(prefix) + r"[ \t]*([^\n;]{1,150})")
        for name, prefix in fields.items()
    ]
    for kind, pattern in rules:
        for m in re.finditer(pattern, text):
            value = (m.group(1) if m.groups() else m[0]).strip()
            if not value or len(value) > 300:
                continue
            if kind == "ip":
                try:
                    ipaddress.ip_address(value)
                except ValueError:
                    continue
            if kind == "iban":
                iban = value.replace(" ", "")
                if int("".join(str(int(x, 36)) for x in iban[4:] + iban[:4])) % 97 != 1:
                    continue
            yield Mention(
                kind=kind,
                value=value,
                where=where,
                excerpt=text[max(0, m.start() - 64) : m.end() + 64].strip(),
            )


def check_office(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if (
            len(z.infolist()) > 3000
            or sum(x.file_size for x in z.infolist()) > 48 * 1024**2
        ):
            raise ValueError("archive size")


def local(tag):
    return tag.rsplit("}", 1)[-1]


def add_time(result, value, offset):
    result.meta["timestamp"] = str(value)[:100]
    try:
        if isinstance(value, str):
            if re.match(r"\d{4}:\d\d:\d\d", value):
                value = value[:10].replace(":", "-") + value[10:]
            value = datetime.fromisoformat(value)
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone(timedelta(minutes=offset)))
            result.meta["assumed UTC offset (min)"] = str(offset)
        result.at = value.astimezone(UTC).isoformat(timespec="minutes")[:16]
    except (ValueError, TypeError, OverflowError):
        result.issues.append("timestamp")


def picture(raw, result, offset):
    with Image.open(io.BytesIO(raw)) as img:
        result.format = img.format
        result.meta["pixels"] = f"{img.width} × {img.height}"
        if img.width * img.height > 36000000:
            raise ValueError("pixels")
        ex = img.getexif()
        details = {**ex, **ex.get_ifd(34665)}
        for key, label in [
            (271, "make"),
            (272, "model"),
            (305, "software"),
            (315, "artist"),
            (42033, "serial"),
            (42036, "lens"),
            (33434, "exposure"),
            (34855, "ISO"),
        ]:
            if details.get(key):
                result.meta[label] = str(details[key])[:250]
        when = details.get(36867) or details.get(306)
        if when:
            add_time(
                result,
                str(when).strip("\0 ")
                + str(details.get(36881) or details.get(36880) or "").strip("\0 "),
                offset,
            )
        gps = ex.get_ifd(34853)
        if gps:

            def decimal(i, positive, negative, limit):
                deg, m, s = map(float, gps[i])
                ref = gps[i - 1]
                if isinstance(ref, bytes):
                    ref = ref.decode("ascii")
                n = deg + m / 60 + s / 3600
                if not (
                    0 <= n <= limit
                    and 0 <= m < 60
                    and 0 <= s < 60
                    and ref in (positive, negative)
                ):
                    raise ValueError("gps")
                return n if ref == positive else -n

            try:
                result.lat, result.lon = (
                    decimal(2, "N", "S", 90),
                    decimal(4, "E", "W", 180),
                )
            except (TypeError, KeyError, ValueError, ZeroDivisionError):
                result.issues.append("gps")
        img.thumbnail((512, 512))
        gray = ImageOps.exif_transpose(img).convert("L").resize((9, 8))
        bits = "".join(
            "1" if gray.getpixel((x, y)) > gray.getpixel((x + 1, y)) else "0"
            for y in range(8)
            for x in range(8)
        )
        result.fingerprint = f"{int(bits, 2):016x}"
        result.meta["brightness"] = str(round(sum(gray.tobytes()) / 72))


def office(raw, result, offset):
    check_office(raw)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if "word/document.xml" in z.namelist():
            result.format = "DOCX"
        elif "xl/workbook.xml" in z.namelist():
            result.format = "XLSX"
        else:
            return
        if "docProps/core.xml" in z.namelist():
            for child in fromstring(z.read("docProps/core.xml")):
                k = local(child.tag)
                if child.text and k in (
                    "creator",
                    "title",
                    "lastModifiedBy",
                    "created",
                    "modified",
                    "subject",
                ):
                    result.meta[k] = child.text[:300]
            if result.meta.get("created"):
                add_time(result, result.meta["created"], offset)
        if result.format == "DOCX":
            page = 1
            index = 0
            for para in fromstring(z.read("word/document.xml")).iter():
                if local(para.tag) != "p":
                    continue
                index += 1
                parts = []
                for x in para.iter():
                    tag = local(x.tag)
                    if tag == "t":
                        parts.append(x.text or "")
                    if tag == "lastRenderedPageBreak" or (
                        tag == "br" and "page" in x.attrib.values()
                    ):
                        if parts:
                            yield f"p.{page} · ¶{index}", "".join(parts)
                        page += 1
                        parts = []
                if parts:
                    yield f"p.{page} · ¶{index}", "".join(parts)
            return
    book = load_workbook(
        io.BytesIO(raw), read_only=True, data_only=True, keep_links=False
    )
    try:
        for sheet in book.worksheets:
            if (sheet.max_column or 0) > 512 or (sheet.max_row or 0) > 50000:
                result.issues.append("limit")
                continue
            for row in sheet.iter_rows(
                max_col=sheet.max_column or 512, max_row=sheet.max_row or 50000
            ):
                for cell in row:
                    if cell.value is not None:
                        yield f"{sheet.title}!{cell.coordinate}", str(cell.value)
    finally:
        book.close()


def chunks(raw, result, offset):
    if raw.startswith(b"%PDF-"):
        result.format = "PDF"
        pdf = PdfReader(io.BytesIO(raw))
        if pdf.is_encrypted:
            result.issues.append("encrypted")
            return
        if pdf.metadata:
            for field in (
                "author",
                "creator",
                "title",
                "subject",
                "producer",
                "creation_date_raw",
                "modification_date_raw",
            ):
                if value := getattr(pdf.metadata, field, None):
                    result.meta[field] = str(value)[:300]
            try:
                if pdf.metadata.creation_date:
                    add_time(result, pdf.metadata.creation_date, offset)
            except ValueError:
                result.issues.append("timestamp")
        for i, page in enumerate(pdf.pages, 1):
            if i > 300:
                result.issues.append("limit")
                break
            yield f"p.{i}", page.extract_text()
    elif raw.startswith(b"PK"):
        result.format = "ZIP"
        yield from office(raw, result, offset)
    elif raw.startswith(
        (b"\xff\xd8", b"\x89PNG", b"GIF8", b"RIFF", b"BM", b"II*", b"MM\0*")
    ):
        picture(raw, result, offset)
    elif raw.startswith(b"\xd0\xcf\x11\xe0"):
        result.format = "OLE"
    elif raw.startswith(b"MZ"):
        result.format = "PE"
    elif raw.startswith(b"\x7fELF"):
        result.format = "ELF"
    elif raw.startswith(b"Rar!"):
        result.format = "RAR"
    elif raw.startswith(b"7z\xbc\xaf"):
        result.format = "7Z"
    elif b"\0" not in raw[:4096] or raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            text = raw.decode(
                "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            )
        except UnicodeError:
            return
        result.format = "TXT"
        for i, line in enumerate(io.StringIO(text), 1):
            yield f"L{i}", line


def inspect_file(file, offset=0, fields=None):
    raw = file["content"]
    sha = hashlib.sha256(raw).hexdigest()
    result = Scan(format="Unknown", sha=sha, valid=sha == file["sha"])
    if not result.valid:
        return result
    size = 0
    try:
        for i, (where, text) in enumerate(chunks(raw, result, offset)):
            if i >= 50000 or size >= 2000000 or len(result.mentions) >= 500:
                result.issues.append("limit")
                break
            size += len(text)
            if len(text) > 200000 and "limit" not in result.issues:
                result.issues.append("limit")
            for item in extract(text[:200000], where, fields or {}):
                result.mentions.append(item)
                if len(result.mentions) == 500:
                    result.issues.append("limit")
                    return result
        if result.format == "PDF" and not size:
            result.issues.append("no text")
    except Exception:
        result.issues.append("unreadable")
    return result
