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
