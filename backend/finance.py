import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from decimal import Decimal, InvalidOperation
from statistics import median

from openpyxl import load_workbook

from backend.documents import check_office
from backend.locales import LANGUAGES, messages
from backend.records import Transfer

COLUMNS = {
    "day": ["date", "day", "дата", "дата операції", "datum", "booking date", "posted"],
    "sender": [
        "from",
        "плательщик",
        "auftraggeber",
        "absender",
        "émetteur",
        "转出方",
        "sender",
        "payer",
        "відправник",
        "платник",
        "debit account",
    ],
    "recipient": [
        "empfänger",
        "получатель",
        "destinataire",
        "转入方",
        "to",
        "recipient",
        "receiver",
        "payee",
        "отримувач",
        "одержувач",
        "credit account",
    ],
    "currency": ["currency", "货币", "devise", "валюта", "ccy", "währung"],
    "amount": ["amount", "сумма", "montant", "金额", "сума", "betrag", "value"],
    "reference": [
        "reference",
        "référence",
        "referenz",
        "交易号",
        "id",
        "transaction id",
        "fitid",
        "номер операції",
    ],
    "account": ["account", "счет", "账号", "рахунок", "konto"],
    "counterparty": ["counterparty", "name", "контрагент", "partner"],
}


for language in LANGUAGES:
    translations = messages(language)
    for field in COLUMNS:
        key = {"day": "date", "amount": "sum"}.get(field, field)
        COLUMNS[field].append(translations[key].casefold())


def day(value):
    if isinstance(value, datetime):
        return value.date()
    for fmt in (
        "%Y-%m-%d",
        "%d.%m.%Y",
        "%Y%m%d",
        "%d/%m/%Y",
        "%Y年%m月%d日",
        "%Y-%m-%d %H:%M:%S",
    ):
        try:
            return datetime.strptime(str(value).strip(), fmt).date()
        except ValueError:
            pass
    raise ValueError("date")


def money(value):
    value = re.sub(r"\s", "", str(value))
    if "," in value and "." in value:
        value = value.replace("," if value.rfind(".") > value.rfind(",") else ".", "")
    number = Decimal(value.replace(",", "."))
    if (
        not number.is_finite()
        or not number
        or abs(number) >= 10**14
        or number.as_tuple().exponent < -6
    ):
        raise ValueError("amount")
    return number


def decode(raw):
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeError:
        return raw.decode("cp1251")


def ofx(text):
    def tag(s, k):
        m = re.search(rf"<{k}>\s*([^<\r\n]+)", s, re.IGNORECASE)
        return m[1].strip() if m else ""

    for block in re.split(r"<(?:CC)?STMTRS>", text, flags=re.IGNORECASE):
        account = tag(block, "ACCTID")
        currency = tag(block, "CURDEF")
        for i, row in enumerate(
            re.split(r"<STMTTRN>", block, flags=re.IGNORECASE)[1:], 1
        ):
            row = re.split(
                r"</(?:STMTTRN|BANKTRANLIST)>", row, maxsplit=1, flags=re.IGNORECASE
            )[0]
            yield (
                i,
                dict(
                    day=tag(row, "DTPOSTED")[:8],
                    account=account,
                    currency=currency,
                    amount=tag(row, "TRNAMT"),
                    reference=tag(row, "FITID"),
                    counterparty=tag(row, "ACCTID")
                    or tag(row, "NAME")
                    or tag(row, "MEMO"),
                ),
            )


def table(rows, aliases):
    names = {a: k for k, values in COLUMNS.items() for a in values}
    names.update({k.casefold(): v for k, v in aliases.items()})
    headings = [names.get(str(v).strip().casefold()) for v in next(rows)]
    used = [h for h in headings if h]
    if len(used) != len(set(used)):
        raise ValueError("columns")
    for n, row in enumerate(rows, 2):
        if any(v is not None and str(v).strip() for v in row):
            yield n, {k: v for k, v in zip(headings, row) if k and v is not None}


def parse(raw, name, aliases=None):
    book = None
    if raw.startswith(b"PK"):
        check_office(raw)
        book = load_workbook(
            io.BytesIO(raw), read_only=True, data_only=True, keep_links=False
        )
        sheet = book.worksheets[0]
        if (sheet.max_column or 0) > 200 or (sheet.max_row or 0) > 30001:
            raise ValueError("size")
        iterator = table(
            sheet.iter_rows(
                values_only=True,
                max_col=sheet.max_column or 200,
                max_row=sheet.max_row or 30001,
            ),
            aliases or {},
        )
    else:
        text = decode(raw)
        if "<OFX>" in text[:2000].upper():
            iterator = ofx(text)
        else:
            sep = (
                csv.Sniffer().sniff(text.splitlines()[0], delimiters=",;\t|").delimiter
            )
            iterator = table(
                csv.reader(io.StringIO(text), delimiter=sep), aliases or {}
            )
    rows = []
    bad = []
    counts = Counter()
    try:
        for i, r in iterator:
            if len(rows) + len(bad) >= 30000:
                raise ValueError("size")
            try:
                amount = money(r.get("amount"))
                a, b = (r.get("sender"), r.get("recipient"))
                if not a and not b:
                    a, b = r.get("account"), r.get("counterparty")
                    if amount > 0:
                        a, b = b, a
                elif amount < 0:
                    raise ValueError("direction")
                if not a or not b:
                    raise ValueError("party")
                entry = Transfer(
                    id="new",
                    day=day(r.get("day")),
                    sender=str(a),
                    recipient=str(b),
                    currency=str(r.get("currency", "")).strip().upper(),
                    amount=abs(amount),
                    reference=str(r.get("reference", "")).strip(),
                    source=f"{name[:240]} · {i}",
                )
                entry.amount = (
                    entry.amount.normalize().quantize(Decimal(1))
                    if entry.amount == int(entry.amount)
                    else entry.amount.normalize()
                )
                data = entry.model_dump(mode="json", exclude={"id", "source"})
                key = json.dumps(data, sort_keys=True)
                counts[key] += 1
                entry.id = hashlib.sha256((key + str(counts[key])).encode()).hexdigest()
                rows.append(entry)
            except (InvalidOperation, ValueError, TypeError):
                bad.append(i)
    finally:
        if book:
            book.close()
    if not rows:
        raise ValueError("statement")
    return {"rows": rows, "invalid": bad}


def analyse(rows, start=None, end=None, currency=""):
    groups = defaultdict(list)
    for r in rows:
        if (
            (not start or r.day >= start)
            and (not end or r.day <= end)
            and (not currency or currency == r.currency)
        ):
            groups[r.currency].append(r)
    return [
        summarize(code, sorted(items, key=lambda r: r.day))
        for code, items in sorted(groups.items())
    ]


def summarize(code, rows):
    totals = defaultdict(Decimal)
    outgoing = defaultdict(list)
    daily = Counter()
    flags = []
    cycles = []
    budget = 120000
    for i, r in enumerate(rows):
        totals[r.sender, r.recipient] += r.amount
        daily[r.sender, r.day] += 1
        outgoing[r.sender].append(i)
    baseline = median([r.amount for r in rows])
    frequency = median(list(daily.values()))
    for (a, d), count in daily.items():
        if count >= max(5, 3 * frequency):
            flags.append(["frequency", a, d, count])
    transit = set()
    for i, r in enumerate(rows):
        if len(rows) >= 4 and r.amount >= 5 * baseline:
            flags.append(["amount", r.sender, r.day, r.amount, r.recipient, r.source])
        if r.sender == r.recipient:
            continue

        def walk(last, path, seen):
            nonlocal budget
            from bisect import bisect_right

            prev = rows[last]
            choices = outgoing[prev.recipient]
            for k in range(bisect_right(choices, last), len(choices)):
                if budget <= 0:
                    return
                budget -= 1
                j = choices[k]
                tx = rows[j]
                if (tx.day - r.day).days > 30:
                    break
                if (
                    len(path) == 1
                    and (tx.day - r.day).days <= 2
                    and r.amount * Decimal(".9") <= tx.amount <= r.amount
                    and tx.recipient not in seen
                ):
                    if r.recipient not in transit:
                        flags.append(
                            [
                                "transit",
                                r.recipient,
                                r.day,
                                r.amount,
                                tx.amount,
                                tx.day,
                                r.source,
                                tx.source,
                            ]
                        )
                        transit.add(r.recipient)
                if tx.recipient == r.sender:
                    if len(cycles) < 200:
                        cycles.append(
                            dict(
                                path=[rows[x].sender for x in path]
                                + [tx.sender, tx.recipient],
                                sent=r.amount,
                                returned=tx.amount,
                                first=r.day,
                                last=tx.day,
                                ids=[rows[x].id for x in path] + [tx.id],
                            )
                        )
                elif tx.recipient not in seen and len(path) < 4:
                    walk(j, path + [j], seen | {tx.recipient})

        walk(i, [i], {r.sender, r.recipient})
    return dict(
        currency=code,
        count=len(rows),
        total=sum(totals.values()),
        median=baseline,
        flows=[[a, b, v] for (a, b), v in totals.items()],
        flags=flags,
        cycles=cycles,
        limited=budget <= 0 or len(cycles) >= 200,
    )
