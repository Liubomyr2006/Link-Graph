import { connectionsAt, ordered } from "./chronology.js";

export function snapshot(doc, at, step) {
  if (!at && step == null) return doc;
  const events = ordered(doc);
  const active = connectionsAt(doc.edges, events, step ?? events.filter((e) => e.at <= at).length);
  return { ...doc, edges: doc.edges.filter((e) => active.has(e.id)) };
}

export function adjacency(graph, directed = false) {
  const adj = new Map(graph.nodes.map((n) => [n.id, new Set()]));
  for (const e of graph.edges) {
    adj.get(e.source).add(e.target);
    if (!directed || e.bidirectional) adj.get(e.target).add(e.source);
  }
  return adj;
}

// A null yield gives the view a chance to cancel searches on dense graphs.
export function* paths(adj, source, target, depth) {
  if (
    source === target ||
    !adj.has(source) ||
    !adj.has(target) ||
    !Number.isInteger(depth) ||
    depth < 1 ||
    depth > 12
  )
    return;
  const reverse = new Map([...adj.keys()].map((id) => [id, []]));
  for (const [u, peers] of adj) for (const v of peers) reverse.get(v).push(u);
  const queue = [target],
    distance = new Map([[target, 0]]);
  for (const v of queue)
    for (const u of reverse.get(v)) {
      if (!distance.has(u)) {
        distance.set(u, distance.get(v) + 1);
        queue.push(u);
      }
    }
  const route = [source],
    seen = new Set(route);
  let work = 0;
  function* walk(node) {
    for (const next of adj.get(node)) {
      if (++work % 5000 === 0) yield null;
      if (seen.has(next) || !distance.has(next) || route.length + distance.get(next) > depth)
        continue;
      if (next === target) {
        yield [...route, next];
        continue;
      }
      route.push(next);
      seen.add(next);
      yield* walk(next);
      route.pop();
      seen.delete(next);
    }
  }
  yield* walk(source);
}

// One Louvain local-moving phase on a simple undirected graph.
function communities(adj) {
  const labels = new Map(),
    totals = new Map();
  let volume = 0;
  for (const [u, peers] of adj) {
    labels.set(u, u);
    totals.set(u, peers.size);
    volume += peers.size;
  }
  for (let pass = 0; volume && pass < 20; pass++) {
    let moved = false;
    for (const [u, peers] of adj) {
      if (!peers.size) continue;
      const prev = labels.get(u),
        votes = new Map();
      for (const v of peers) {
        const group = labels.get(v);
        votes.set(group, (votes.get(group) || 0) + 1);
      }
      totals.set(prev, totals.get(prev) - peers.size);
      const gain = (k) => (votes.get(k) || 0) * volume - totals.get(k) * peers.size;
      let best = prev;
      for (const key of votes.keys()) if (gain(key) > gain(best)) best = key;
      totals.set(best, totals.get(best) + peers.size);
      labels.set(u, best);
      if (best !== prev) moved = true;
    }
    if (!moved) break;
  }
  const groups = new Map();
  for (const [id, key] of labels) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return { labels, groups: [...groups.values()].sort((a, b) => b.length - a.length) };
}

function rank(adj) {
  const n = adj.size;
  let scores = new Map([...adj.keys()].map((k) => [k, 1 / n]));
  for (let round = 0; round < 40 && n; round++) {
    let rest = 0;
    for (const [u, peers] of adj) if (!peers.size) rest += scores.get(u);
    const next = new Map();
    let delta = 0;
    for (const [v, peers] of adj) {
      let sum = rest / n;
      for (const u of peers) sum += scores.get(u) / adj.get(u).size;
      const score = 0.15 / n + 0.85 * sum;
      delta += Math.abs(scores.get(v) - score);
      next.set(v, score);
    }
    scores = next;
    if (delta < 1e-8) break;
  }
  return [...scores].sort((a, b) => b[1] - a[1]);
}

// Iterative low-link traversal. Keep only the closing edge of each basis cycle.
function structure(adj) {
  const parent = new Map(),
    order = new Map(),
    low = new Map(),
    cuts = new Set(),
    back = [];
  for (const root of adj.keys()) {
    if (order.has(root)) continue;
    const stack = [];
    function visit(id) {
      low.set(id, order.size);
      order.set(id, order.size);
      stack.push({ id, peers: adj.get(id).values() });
    }
    let children = 0;
    visit(root);
    while (stack.length) {
      const { id: u, peers } = stack.at(-1),
        { done, value: v } = peers.next(),
        p = parent.get(u);
      if (done) {
        stack.pop();
        if (p !== undefined) {
          low.set(p, Math.min(low.get(p), low.get(u)));
          if (p !== root && low.get(u) >= order.get(p)) cuts.add(p);
        } else if (children > 1) cuts.add(root);
      } else if (!order.has(v)) {
        if (u === root) children++;
        parent.set(v, u);
        visit(v);
      } else if (v !== p && order.get(v) < order.get(u)) {
        low.set(u, Math.min(low.get(u), order.get(v)));
        back.push([u, v]);
      }
    }
  }
  function cycle(index) {
    const [u, v] = back[index],
      list = [u];
    while (list.at(-1) !== v) list.push(parent.get(list.at(-1)));
    return [...list, u];
  }
  return { cuts, cycle, cycles: back.length };
}

export function metrics(graph) {
  const adj = adjacency(graph),
    { groups, labels } = communities(adj);
  const scan = structure(adj);
  const connectors = [];
  for (const [id, peers] of adj) {
    const other = new Set([...peers].map((v) => labels.get(v)));
    other.delete(labels.get(id));
    if (other.size || scan.cuts.has(id))
      connectors.push({ id, external: other.size, cut: scan.cuts.has(id) });
  }
  connectors.sort((a, b) => Number(b.cut) - Number(a.cut) || b.external - a.external);
  return { adj, groups, labels, rank: rank(adj), connectors, ...scan };
}
