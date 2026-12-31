import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, compare } from "../static/modules/analysis.js";
const doc = {
  nodes: ["Alpha", "Bravo", "Charlie", "Delta", "alpha"].map((label) => ({
    id: label,
    label,
    type: "input",
  })),
  edges: [
    ["Alpha", "Bravo"],
    ["Charlie", "Bravo"],
    ["Bravo", "Delta"],
  ].map(([source, target]) => ({ source, target })),
};
test("paths and groups are independent of arrow direction", () => {
  const a = analyze(doc);
  assert.deepEqual(a.path("Alpha", "Charlie"), ["Alpha", "Bravo", "Charlie"]);
  assert.deepEqual(a.path("Alpha", "alpha"), []);
  assert.deepEqual(a.common("Charlie", "Delta"), ["Bravo"]);
  assert.deepEqual(a.rank[0], ["Bravo", 3]);
  assert.deepEqual(a.duplicates, [["Alpha", "alpha"]]);
  assert.equal(a.components.length, 2);
});
test("matching by name and type", () => {
  const b = {
    nodes: [
      { label: "ALPHA", type: "input" },
      { label: "Charlie", type: "profile" },
    ],
  };
  assert.deepEqual(
    compare(doc, b).map((g) => g.length),
    [2, 3, 1],
  );
});

import {
  ordered,
  connectionsAt,
  routePoints,
  cleanReferences,
} from "../static/modules/chronology.js";

test("events can end, restore and suspend links, leaving undated links intact", () => {
  const edges = ["a", "b", "fixed"].map((id) => ({ id }));
  const events = ordered({
    events: [
      { at: "2026-03-02T09:00", starts: ["b"], ends: ["a"] },
      { at: "2026-03-01T10:00", starts: ["a"], ends: ["b"] },
      { at: "2026-03-03T19:00", starts: ["a"], ends: [] },
    ],
  });
  const visible = (step) => [...connectionsAt(edges, events, step)].sort();
  assert.deepEqual(visible(0), ["b", "fixed"]);
  assert.deepEqual(visible(1), ["a", "fixed"]);
  assert.deepEqual(visible(2), ["b", "fixed"]);
  assert.deepEqual(visible(3), ["a", "b", "fixed"]);
  assert.deepEqual(visible(0), ["b", "fixed"]);
});

test("routes skip events without coordinates and cross the date line locally", () => {
  assert.deepEqual(
    routePoints([
      { lat: 0, lon: 179 },
      { lat: null, lon: null },
      { lat: 0, lon: -179 },
    ]),
    [
      [0, 179],
      [0, 181],
    ],
  );
});

test("removing graph elements preserves the event and drops dangling references", () => {
  const event = { nodes: ["ok", "old"], starts: ["x"], ends: ["y"] };
  cleanReferences({ events: [event], nodes: [{ id: "ok" }], edges: [{ id: "y" }] });
  assert.deepEqual(event, { nodes: ["ok"], starts: [], ends: ["y"] });
});

import { adjacency, metrics, paths, snapshot } from "../static/modules/network.js";

function fixture(pairs) {
  return {
    nodes: [...new Set(pairs.join(""))].map((id) => ({ id })),
    edges: pairs.map((id) => ({ id, source: id[0], target: id[1] })),
  };
}

test("two triangles have separate communities, two cut vertices and two independent cycles", () => {
  const graph = fixture(["ab", "bc", "ca", "cd", "de", "ef", "fd"]);
  const stats = metrics(graph);
  assert.deepEqual([...stats.cuts].sort(), ["c", "d"]);
  assert.deepEqual(stats.groups.map((g) => g.sort().join("")).sort(), ["abc", "def"]);
  assert.equal(stats.cycles, 2);
  assert.equal(stats.cycle(0)[0], stats.cycle(0).at(-1));
  assert.deepEqual(
    stats.rank
      .slice(0, 2)
      .map(([id]) => id)
      .sort(),
    ["c", "d"],
  );
  assert.deepEqual(
    stats.connectors.map((x) => x.external),
    [1, 1],
  );
  assert.equal(metrics(fixture(["ab", "ac", "ad"])).cuts.has("a"), true);
  assert.equal(metrics(fixture([])).cycles, 0);
});

test("paths are simple, bounded by edge count and optionally directional", () => {
  const graph = fixture(["ab", "bc", "ac", "bd", "cd"]);
  const all = (depth) =>
    [...paths(adjacency(graph), "a", "d", depth)].map((route) => route.join("")).sort();
  assert.deepEqual(all(1), []);
  assert.deepEqual(all(2), ["abd", "acd"]);
  assert.deepEqual(all(3), ["abcd", "abd", "acbd", "acd"]);
  assert.deepEqual([...paths(adjacency(graph, true), "d", "a", 4)], []);
  graph.edges[0].bidirectional = true;
  assert.deepEqual([...paths(adjacency(graph, true), "b", "a", 1)], [["b", "a"]]);
});

test("only links active at the chosen UTC minute affect the analysis", () => {
  const graph = fixture(["ab", "bc", "ca"]);
  graph.events = [
    { at: "2026-03-04T10:00", starts: ["ca"], ends: [] },
    { at: "2026-03-05T10:05", starts: [], ends: ["ca"] },
  ];
  const count = (at) => metrics(snapshot(graph, at)).cycles;
  assert.deepEqual(
    [count("2026-03-04T09:59"), count("2026-03-04T10:00"), count("2026-03-05T10:05"), count("")],
    [0, 1, 0, 1],
  );
});

test("same-minute steps and dated snapshots use the same event rules", () => {
  const graph = fixture(["ab", "bc"]);
  const at = "2026-05-01T13:00";
  graph.events = [
    { at, starts: ["ab"], ends: [] },
    { at, starts: ["bc"], ends: [] },
  ];
  assert.equal(snapshot(graph, "", 0).edges.length, 0);
  assert.equal(snapshot(graph, at, 1).edges.length, 1);
  assert.equal(snapshot(graph, at).edges.length, 2);
});
test("removing a referenced event keeps the evidence for manual review", () => {
  const fact = { text: "Photograph", node_id: "n", event_id: "gone", verdict: "supports" };
  const node = { id: "n", profile: { organization_ids: ["gone"], documents: [] } };
  cleanReferences({ nodes: [node], edges: [], events: [], hypotheses: [{ facts: [fact] }] });
  assert.deepEqual(node.profile.organization_ids, []);
  assert.deepEqual(fact, { text: "Photograph", node_id: "n", event_id: null, verdict: "pending" });
});

import { mergeNodes, promote, recordScan, similar } from "../static/modules/records.js";

test("merging a profile retains evidence, links, claims and timeline references", () => {
  const d = {
    nodes: ["a", "b", "c"].map((id) => ({
      id,
      label: id,
      data: { source: id },
      profile: { contacts: [id], documents: [], organization_ids: [] },
    })),
    edges: [
      { id: "old", source: "b", target: "a" },
      { id: "keep", source: "b", target: "c" },
    ],
    comments: [{ node_id: "b" }],
    hypotheses: [{ facts: [{ node_id: "b", text: "test" }] }],
    notes: { a: "one", b: "two" },
    roles: [{ owner: "b", company: "c" }],
    claims: [{ subject: "b" }],
    events: [{ nodes: ["a", "b"], starts: ["old", "keep"], ends: [] }],
    dismissed: [["b", "c"]],
  };
  assert.equal(mergeNodes(d, "b", "c"), false);
  assert.equal(mergeNodes(d, "a", "b"), true);
  assert.deepEqual(d.events[0], { nodes: ["a"], starts: ["keep"], ends: [] });
  assert.equal(d.edges[0].source, "a");
  assert.deepEqual(d.nodes[0].profile.contacts, ["a", "b"]);
  assert.equal(d.hypotheses[0].facts[0].node_id, "a");
  assert.equal(d.comments[0].node_id, "a");
  assert.equal(d.roles[0].owner, "a");
  assert.equal(d.claims[0].subject, "a");
  assert.match(d.notes.a, /two/);
  assert.deepEqual(d.dismissed, []);
});

test("repeated scans preserve user edits and source references", () => {
  const d = {
    nodes: [{ id: "f", label: "test.pdf", data: { file_id: "abc" } }],
    edges: [],
    events: [],
    scans: {},
    notes: {},
  };
  const scan = {
    valid: true,
    at: "2026-03-01T10:00",
    format: "PDF",
    meta: {},
    mentions: [{ kind: "person", where: "p.2", value: "Sample Name", excerpt: "Sample Name here" }],
  };
  recordScan(d, "f", scan);
  d.events[0].at = "2026-03-01T09:00";
  recordScan(d, "f", { ...scan, at: "2026-03-01T12:00" });
  assert.equal(d.events.length, 1);
  assert.equal(d.events[0].at, "2026-03-01T09:00");
  for (let i = 0; i < 2; i++) promote(d, [{ id: "f", index: 0 }]);
  assert.equal(d.nodes.length, 2);
  assert.equal(d.nodes[1].data.source, "test.pdf · p.2");
  assert.equal(d.edges[0].source, "f");
  assert.equal(d.notes[d.nodes[1].id], "Sample Name here");
});

test("exact duplicate and low-distance image are different signals", () => {
  const first = {
    sha: "1",
    fingerprint: "0000000000000001",
    valid: true,
    meta: { brightness: "80" },
  };
  const { pairs } = similar({
    a: first,
    b: first,
    c: { ...first, sha: "3", fingerprint: "0000000000000003" },
  });
  assert.deepEqual(pairs, [
    ["a", "b", 0, true],
    ["a", "c", 1, false],
  ]);
});
