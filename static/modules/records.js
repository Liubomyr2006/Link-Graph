import { cleanReferences } from "./chronology.js";

const unique = (xs) => [...new Set(xs.filter(Boolean))];

export function mergeNodes(doc, keep, drop) {
  const a = doc.nodes.find((n) => n.id === keep),
    b = doc.nodes.find((n) => n.id === drop);
  if (
    !a ||
    !b ||
    a === b ||
    a.data.file_id ||
    b.data.file_id ||
    doc.roles.some((r) => [keep, drop].includes(r.owner) && [keep, drop].includes(r.company))
  )
    return false;
  const remap = (id) => (id === drop ? keep : id);
  const p = (a.profile ??= {}),
    q = b.profile || {};
  const memo = [doc.notes[keep], doc.notes[drop], b.data.source, b.data.value, b.data.url];
  for (const [k, v] of Object.entries(b.properties || {})) {
    if (a.type === b.type && !a.properties[k]) a.properties[k] = v;
    else if (a.properties[k] !== v) memo.push(k + " · " + v);
  }
  for (const [k, v] of Object.entries(b.data)) {
    if (
      !["tag", "group", "status", "confidence", "query", "url", "value", "source"].includes(k) ||
      v == null ||
      v === ""
    )
      continue;
    if (a.data[k] == null || a.data[k] === "") a.data[k] = v;
    else if (a.data[k] !== v) memo.push(k + " · " + v);
  }
  if (memo.some(Boolean)) doc.notes[keep] = unique(memo).join("\n");
  p.full_name ||= q.full_name || a.label.slice(0, 300);
  p.photo ||= q.photo || "";
  for (const key of [
    "aliases",
    "contacts",
    "places",
    "organizations",
    "organization_ids",
    "documents",
    "sources",
  ])
    p[key] = unique([...(p[key] || []), ...(q[key] || [])]);
  p.aliases = unique([...p.aliases, b.label, q.full_name]).filter((x) => x !== p.full_name);
  p.sources = unique([...p.sources, b.data.source]);
  delete doc.notes[drop];
  doc.nodes = doc.nodes.filter((n) => n !== b);
  for (const n of doc.nodes)
    if (n.profile)
      for (const k of ["organization_ids", "documents"])
        n.profile[k] = unique(n.profile[k].map(remap)).filter((id) => id !== n.id);
  for (const edge of doc.edges) {
    edge.source = remap(edge.source);
    edge.target = remap(edge.target);
  }
  doc.edges = doc.edges.filter((e) => e.source !== e.target);
  for (const c of doc.comments) c.node_id = remap(c.node_id);
  for (const h of doc.hypotheses) for (const fact of h.facts) fact.node_id = remap(fact.node_id);
  for (const e of doc.events) e.nodes = unique(e.nodes.map(remap));
  for (const r of doc.roles) {
    r.owner = remap(r.owner);
    r.company = remap(r.company);
  }
  for (const c of doc.claims) c.subject = remap(c.subject);
  cleanReferences(doc);
  return true;
}

export function recordScan(doc, id, scan) {
  const old = doc.scans[id];
  doc.scans[id] = scan;
  if (!scan.valid || !scan.at) return;
  const n = doc.nodes.find((n) => n.id === id);
  const eventId = "meta:" + n.data.file_id;
  const existing = doc.events.find((e) => e.id === eventId);
  if (existing) {
    if (existing.at === old?.at) existing.at = scan.at;
    return;
  }
  doc.events.push({
    id: eventId,
    title: n.label.slice(0, 200),
    at: scan.at,
    lat: scan.lat,
    lon: scan.lon,
    place: "",
    note: [scan.format, scan.meta.timestamp, scan.meta.model].filter(Boolean).join(" · "),
    nodes: [id],
    starts: [],
    ends: [],
  });
}

export function promote(doc, items, title = (k) => k, citation = (s) => s) {
  const existing = new Set(doc.edges.map((e) => e.label + "|" + e.source));
  const sources = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const { id, index } of items) {
    const m = doc.scans[id].mentions[index],
      source = sources.get(id);
    const label = m.kind + " · " + m.where + " · " + m.value;
    if (existing.has(label + "|" + id)) continue;
    existing.add(label + "|" + id);
    const nid = crypto.randomUUID(),
      i = doc.nodes.length;
    const origin = source.label + " · " + citation(m.where);
    doc.nodes.push({
      id: nid,
      label: m.value,
      type:
        { email: "email", domain: "domain", person: "profile", company: "profile" }[m.kind] ||
        "input",
      position: { x: (i % 7) * 175, y: Math.floor(i / 7) * 120 },
      data: { source: origin, tag: title(m.kind) },
      profile: { documents: [id], sources: [origin] },
    });
    doc.notes[nid] = m.excerpt;
    doc.edges.push({ id: crypto.randomUUID(), label, caption: "mention", source: id, target: nid });
  }
}

export function similar(scans) {
  const groups = new Map(),
    pics = [],
    pairs = [];
  for (const [id, s] of Object.entries(scans)) {
    if (!s.valid) continue;
    const first = groups.get(s.sha);
    if (first) {
      pairs.push([first, id, 0, true]);
      continue;
    }
    groups.set(s.sha, id);
    if (!s.fingerprint) continue;
    const hash = BigInt("0x" + s.fingerprint);
    if (pics.length < 1200)
      for (const other of pics) {
        if (Math.abs(+s.meta.brightness - other.light) > 32) continue;
        let v = hash ^ other.hash,
          d = 0;
        while (v && d <= 6) {
          d++;
          v &= v - 1n;
        }
        if (d <= 6) {
          pairs.push([other.id, id, d, false]);
          break;
        }
      }
    pics.push({ id, hash, light: +s.meta.brightness });
  }
  return { pairs, limited: pics.length > 1200 };
}
