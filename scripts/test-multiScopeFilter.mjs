/** Quick unit checks for multi-select filter semantics (all / none / partial). */
import assert from "node:assert/strict";
import {
  MULTI_FILTER_ALL,
  MULTI_FILTER_NONE,
  toggleMultiAll,
  toggleMultiOption,
  filterRowsByAssemblySelection,
  filterRowsByWardSelection,
} from "../src/lib/multiScopeFilter.ts";

const rows = [
  { id: 1, asm: "A", ward: "W1" },
  { id: 2, asm: "B", ward: "W2" },
];

assert.deepEqual(
  filterRowsByAssemblySelection(rows, MULTI_FILTER_ALL, (r) => r.asm),
  rows,
);
assert.deepEqual(
  filterRowsByAssemblySelection(rows, MULTI_FILTER_NONE, (r) => r.asm),
  [],
);
assert.equal(
  filterRowsByAssemblySelection(
    rows,
    { mode: "partial", selected: ["A"] },
    (r) => r.asm,
  ).length,
  1,
);

let v = MULTI_FILTER_ALL;
v = toggleMultiAll(v, ["A", "B"]);
assert.equal(v.mode, "none");
v = toggleMultiAll(v, ["A", "B"]);
assert.equal(v.mode, "all");

v = toggleMultiOption(MULTI_FILTER_NONE, "A", ["A", "B"]);
assert.deepEqual(v, { mode: "partial", selected: ["A"] });

assert.equal(
  filterRowsByWardSelection(rows, { mode: "partial", selected: ["W2"] }, (r) => r.ward).length,
  1,
);

console.log("multiScopeFilter: OK");