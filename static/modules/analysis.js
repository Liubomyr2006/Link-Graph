export const identity = (n) => n.type + ":" + n.label.normalize("NFKC").trim().toLowerCase();
export function analyze(doc) {
  const neighbors = new Map(doc.nodes.map((n) => [n.id, new Set()]));
  for (const e of doc.edges) {
    neighbors.get(e.source).add(e.target);
    neighbors.get(e.target).add(e.source);
  }
  const unseen = new Set(neighbors.keys()),
    components = [],
    same = new Map();
  for (const n of doc.nodes) {
    const key = identity(n);
    if (!same.has(key)) same.set(key, []);
    same.get(key).push(n.id);
    if (!unseen.delete(n.id)) continue;
    const queue = [n.id];
    for (const id of queue)
      for (const peer of neighbors.get(id)) if (unseen.delete(peer)) queue.push(peer);
    components.push(queue);
  }
  const rank = Array.from(neighbors, ([id, peers]) => [id, peers.size]).sort((a, b) => b[1] - a[1]);
  function path(start, end) {
    const queue = [start],
      parent = new Map([[start, null]]);
    for (const id of queue) {
      if (id === end) {
        let route = [];
        for (let i = id; i; i = parent.get(i)) route.unshift(i);
        return route;
      }
      for (const peer of neighbors.get(id))
        if (!parent.has(peer)) {
          queue.push(peer);
          parent.set(peer, id);
        }
    }
    return [];
  }
  return {
    rank,
    components,
    duplicates: [...same.values()].filter((g) => g.length > 1),
    path,
    common: (a, b) => [...neighbors.get(a)].filter((id) => neighbors.get(b).has(id)),
  };
}
export function compare(doc, other) {
  const left = new Set(doc.nodes.map(identity)),
    right = new Set(other.nodes.map(identity));
  return [
    doc.nodes.filter((n) => right.has(identity(n))),
    doc.nodes.filter((n) => !right.has(identity(n))),
    other.nodes.filter((n) => !left.has(identity(n))),
  ];
}
