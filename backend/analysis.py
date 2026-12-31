import math
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from decimal import Decimal
from itertools import combinations

TABLE = str.maketrans(
    dict(
        zip(
            "абвгґдеєжзиіїйклмнопрстуфхцчшщьюяёыэъ",
            [
                "a",
                "b",
                "v",
                "h",
                "g",
                "d",
                "e",
                "ye",
                "zh",
                "z",
                "y",
                "i",
                "yi",
                "i",
                "k",
                "l",
                "m",
                "n",
                "o",
                "p",
                "r",
                "s",
                "t",
                "u",
                "f",
                "kh",
                "ts",
                "ch",
                "sh",
                "shch",
                "_",
                "yu",
                "ya",
                "yo",
                "y",
                "e",
                "_",
            ],
        )
    )
)


def normalize(value):
    text = unicodedata.normalize("NFKD", value.casefold().translate(TABLE))
    return " ".join(
        re.findall(r"[^\W_]+", "".join(c for c in text if not unicodedata.combining(c)))
    )


VARIANTS = {
    alias: canonical
    for canonical, aliases in {
        "alexander": ("oleksandr", "aleksandr", "aleksander", "alexandr", "olexandr"),
        "oleksii": ("oleksiy", "oleksij", "alexey", "aleksei", "oleksy"),
        "andrii": ("andriy", "andrij", "andrei", "andrey"),
        "yurii": ("iurii", "yuriy", "yurij", "yuri"),
        "serhii": ("serhiy", "sergey", "sergei", "sergiy"),
        "dmytro": ("dmitry", "dmitrii", "dmitriy"),
        "nataliia": ("nataliya", "natalia"),
        "mariia": ("maria", "mariya"),
        "kateryna": ("katerina", "ekaterina"),
        "yuliia": ("iuliia", "yulia", "julia", "yuliya"),
        "mykhailo": ("mikhail", "mihail", "mykhaylo"),
        "viktoriia": ("viktoria", "victoria", "viktoriya"),
    }.items()
    for alias in aliases
}


def name_key(s):
    parts = normalize(s).split()
    if len(parts) > 1:
        parts[0] = VARIANTS.get(parts[0], parts[0])
    return " ".join(parts)


def matches(doc):
    records = {}
    blocks = defaultdict(list)
    dismissed = {tuple(sorted(x)) for x in doc.dismissed}
    births = defaultdict(set)
    for c in doc.claims:
        if c.kind == "birth":
            births[c.subject].add(c.value)
    org_names = {n.id: normalize(n.label) for n in doc.nodes}
    for n in doc.nodes:
        if n.data.file_id or n.type in ("file", "folder", "image", "link"):
            continue
        p = n.profile
        names = {
            name_key(s) for s in [n.label, *([p.full_name, *p.aliases] if p else [])]
        } - {""}
        initials = {
            v.split()[0][0] + " " + v.split()[-1] for v in names if len(v.split()) >= 2
        }
        contacts = {
            re.sub(r"[\s()+-]", "", s)
            if re.fullmatch(r"[\d\s()+-]+", s)
            else s.strip().casefold()
            for s in (p.contacts if p else [])
            if s.strip()
        }
        orgs = (
            (
                {normalize(x) for x in p.organizations}
                | {org_names[key] for key in p.organization_ids}
            )
            - {""}
            if p
            else set()
        )
        props = {
            normalize(k) + "=" + normalize(v)
            for k, v in n.properties.items()
            if v.strip() and normalize(v)
        }
        for key, v in n.properties.items():
            if (
                key.strip().casefold()
                in {
                    "date of birth",
                    "birth date",
                    "дата народження",
                    "dob",
                    "geburtsdatum",
                    "date de naissance",
                    "дата рождения",
                    "出生日期",
                    "生日",
                }
                and v.strip()
            ):
                births[n.id].add(v.strip())
        records[n.id] = {
            "name": names,
            "initial": initials,
            "contact": contacts,
            "organization": orgs,
            "property": props,
            "birth": births[n.id],
        }
        for k, values in records[n.id].items():
            for value in values:
                blocks[k, value].append(n.id)
    pairs = set()
    limited = False
    for (field, _), group in sorted(blocks.items(), key=lambda x: len(x[1])):
        if len(group) > 100 or len(pairs) > 50000:
            limited = True
            continue
        pairs.update(combinations(sorted(group), 2))
    hits = []
    for a, b in sorted(pairs - dismissed):
        x, y = records[a], records[b]
        shared = {k: sorted(x[k] & y[k])[:4] for k in x if x[k] & y[k]}
        if "name" in shared:
            shared.pop("initial", None)
        elif "initial" in shared and not any(
            len(n.split()[0]) == 1 for n in x["name"] | y["name"]
        ):
            shared.pop("initial")
        if not ({"name", "initial", "contact"} & shared.keys() or len(shared) >= 2):
            continue
        if x["birth"] and y["birth"] and not shared.get("birth"):
            shared["birthConflict"] = sorted(x["birth"] | y["birth"])
        hits.append(dict(a=a, b=b, reasons=shared))
    hits.sort(
        key=lambda h: (
            "contact" in h["reasons"],
            "name" in h["reasons"],
            len(h["reasons"]),
        ),
        reverse=True,
    )
    return dict(pairs=hits[:500], limited=limited or len(hits) > 500)


def active(r, at):
    return (not r.start or r.start <= at) and (not r.end or r.end >= at)


def corporate(doc, at, root):
    roles = [r for r in doc.roles if active(r, at)]
    children = defaultdict(list)
    addresses = defaultdict(set)
    paths = []
    cycles = []
    for role in roles:
        if role.share:
            children[role.owner].append(role)
    for c in doc.claims:
        if c.kind == "address":
            addresses[normalize(c.value)].add(c.subject)
    for node in doc.nodes:
        for key, val in node.properties.items():
            if key.strip().casefold() in (
                "address",
                "адреса",
                "adresse",
                "registered address",
                "адрес",
                "地址",
                "注册地址",
                "geschäftsanschrift",
                "siège social",
            ):
                addresses[normalize(val)].add(node.id)
    totals = defaultdict(Decimal)
    limited = False

    def visit(path, weight):
        nonlocal limited
        for r in children[path[-1]]:
            if len(paths) + len(cycles) >= 3000 or len(path) > 16:
                limited = True
                return
            branch = path + [r.company]
            if r.company in path:
                cycles.append(branch)
                continue
            percent = weight * r.share / 100
            totals[r.company] += percent
            paths.append(dict(path=branch, share=format(percent, "f")))
            visit(branch, percent)

    if root:
        visit([root], Decimal(100))
    return dict(
        roles=roles,
        paths=paths,
        cycles=cycles,
        limited=limited,
        totals=totals,
        addresses={k: sorted(v) for k, v in addresses.items() if k and len(v) > 1},
    )


def distance(a, b):
    lat1, lat2 = map(math.radians, [a.lat, b.lat])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(math.radians(b.lon - a.lon) / 2) ** 2
    )
    return 12742 * math.asin(math.sqrt(min(1, h)))


def conflicts(doc, speed):
    found = []
    groups = defaultdict(dict)
    locations = defaultdict(list)
    companies = defaultdict(list)
    trust = {n.id: n.data.confidence for n in doc.nodes}

    def flag(kind, subject, values, sources, weights):
        if len(found) <= 500:
            found.append(
                dict(
                    kind=kind,
                    subject=subject,
                    values=values,
                    sources=sources,
                    trust=weights,
                )
            )

    for c in doc.claims:
        groups[c.subject, c.kind, c.topic.strip().casefold()].setdefault(
            " ".join(c.value.casefold().split()), c
        )
    for (subject, kind, topic), values in groups.items():
        if len(values) > 1:
            rows = sorted(values.values(), key=lambda x: -x.trust)[:10]
            flag(
                kind,
                subject,
                [topic, *[x.value for x in rows]],
                [x.source for x in rows],
                [x.trust for x in rows],
            )
    for event in doc.events:
        if event.lat is not None:
            for n in event.nodes:
                locations[n].append(event)
    for subject, events in locations.items():
        events.sort(key=lambda e: e.at)
        for a, b in zip(events, events[1:]):
            hours = (
                datetime.fromisoformat(b.at) - datetime.fromisoformat(a.at)
            ).total_seconds() / 3600
            km = distance(a, b)
            if km > max(1, speed * hours):
                flag(
                    "travel",
                    subject,
                    [
                        f"{km:.1f} km",
                        f"{hours * 60:.0f} min",
                        f"{km / hours:.0f} km/h" if hours else "UTC",
                    ],
                    [f"{x.title} · {x.at} UTC" for x in (a, b)],
                    [
                        x.trust if x.trust is not None else trust[subject]
                        for x in (a, b)
                    ],
                )
    for r in doc.roles:
        if r.share:
            companies[r.company].append(r)
    for subject, rows in companies.items():
        changes = defaultdict(list)
        for r in rows:
            changes[(r.start or date.min).toordinal()].append((1, r))
            if r.end:
                changes[r.end.toordinal() + 1].append((-1, r))
        current = {}
        total = Decimal(0)
        counts = Counter()
        for d, updates in sorted(changes.items()):
            for sign, r in updates:
                total += r.share * sign
                counts[r.owner] += sign
                if sign == 1:
                    current[r.id] = r
                else:
                    del current[r.id]
            if total > 100 or any(counts[r.owner] > 1 for _, r in updates):
                items = list(current.values())[:10]
                flag(
                    "ownership",
                    subject,
                    [str(date.fromordinal(d)) if d > 1 else "", f"{total}%"],
                    [x.source for x in items],
                    [x.trust for x in items],
                )
                break
    refs = {}
    for t in doc.transfers:
        if not t.reference:
            continue
        key = t.sender, t.reference
        old = refs.setdefault(key, t)
        if (old.amount, old.currency, old.day, old.recipient) != (
            t.amount,
            t.currency,
            t.day,
            t.recipient,
        ):
            flag(
                "transaction",
                "",
                [
                    t.reference,
                    *[
                        f"{x.day} · {x.sender} → {x.recipient} · {x.amount} {x.currency}"
                        for x in (old, t)
                    ],
                ],
                [old.source, t.source],
                [],
            )
    return dict(flags=found[:500], limited=len(found) > 500)
