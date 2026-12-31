export function ordered(doc) {
  return [...(doc.events || [])].sort((a, b) => a.at.localeCompare(b.at));
}

export function connectionsAt(edges, events, step) {
  const active = new Set(edges.map((e) => e.id));
  const seen = new Set();
  for (const event of events) {
    for (const id of event.starts) if (!seen.has(id)) active.delete(id);
    for (const id of [...event.starts, ...event.ends]) seen.add(id);
  }
  for (const event of events.slice(0, step)) {
    for (const id of event.starts) active.add(id);
    for (const id of event.ends) active.delete(id);
  }
  return active;
}

export function routePoints(events) {
  const points = [];
  for (const e of events) {
    if (e.lat == null || e.lon == null) continue;
    const prev = points.at(-1)?.[1] ?? e.lon;
    points.push([e.lat, e.lon + 360 * Math.round((prev - e.lon) / 360)]);
  }
  return points;
}

export function cleanReferences(doc) {
  const nodes = new Set(doc.nodes.map((n) => n.id)),
    edges = new Set(doc.edges.map((e) => e.id));
  if (doc.roles) doc.roles = doc.roles.filter((x) => nodes.has(x.owner) && nodes.has(x.company));
  if (doc.claims) doc.claims = doc.claims.filter((x) => nodes.has(x.subject));
  if (doc.dismissed)
    doc.dismissed = doc.dismissed.filter((pair) => pair.every((x) => nodes.has(x)));
  for (const id of Object.keys(doc.scans || {})) if (!nodes.has(id)) delete doc.scans[id];
  const events = new Set((doc.events || []).map((e) => e.id));
  for (const n of doc.nodes)
    if (n.profile) {
      for (const k of ["documents", "organization_ids"])
        n.profile[k] = n.profile[k].filter((id) => nodes.has(id));
    }
  for (const h of doc.hypotheses || []) {
    for (const f of h.facts) {
      const lost = (f.node_id && !nodes.has(f.node_id)) || (f.event_id && !events.has(f.event_id));
      if (!lost) continue;
      if (!nodes.has(f.node_id)) f.node_id = null;
      if (!events.has(f.event_id)) f.event_id = null;
      f.verdict = "pending";
    }
    h.facts = h.facts.filter((f) => f.text.trim() || f.node_id || f.event_id);
  }
  for (const e of doc.events || []) {
    e.nodes = e.nodes.filter((id) => nodes.has(id));
    e.starts = e.starts.filter((id) => edges.has(id));
    e.ends = e.ends.filter((id) => edges.has(id));
  }
}
