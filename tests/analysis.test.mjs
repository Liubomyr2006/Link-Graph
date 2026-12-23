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
