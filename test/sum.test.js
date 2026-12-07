import { test } from "node:test";
import assert from "node:assert/strict";
import { sum } from "../src/sum.js";

test("adds numbers, with empty and single-element arrays", () => {
  assert.equal(sum([]), 0);
  assert.equal(sum([7]), 7);
  assert.equal(sum([1, 2, 3]), 6);
  assert.equal(sum([-5, 2, -1]), -4);
  assert.equal(sum([1.5, -0.5, 2]), 3);
  assert.equal(sum([0.1, 0.2]), 0.30000000000000004);
});

test("infinities add as in JavaScript; mixed signs give NaN", () => {
  assert.equal(sum([1, Infinity]), Infinity);
  assert.equal(sum([1, -Infinity]), -Infinity);
  assert.ok(Number.isNaN(sum([Infinity, -Infinity])));
});

test("does not modify the input array", () => {
  const input = [3, 1, 2];
  sum(input);
  assert.deepEqual(input, [3, 1, 2]);
});

test("non-array argument throws TypeError", () => {
  for (const bad of [5, "1,2", undefined, null, { length: 0 }]) {
    assert.throws(() => sum(bad), {
      name: "TypeError",
      message: "sum: numbers must be an array",
    });
  }
});

test("non-number element throws TypeError", () => {
  for (const bad of ["1", undefined, null, 1n]) {
    assert.throws(() => sum([1, bad]), {
      name: "TypeError",
      message: "sum: every element must be a number",
    });
  }
  assert.throws(() => sum([1, , 3]), {
    name: "TypeError",
    message: "sum: every element must be a number",
  });
});

test("NaN element throws RangeError; TypeError wins when both present", () => {
  assert.throws(() => sum([1, NaN]), {
    name: "RangeError",
    message: "sum: no element may be NaN",
  });
  assert.throws(() => sum([NaN, "1"]), {
    name: "TypeError",
    message: "sum: every element must be a number",
  });
});

test("sum is a named export with no default export", async () => {
  const mod = await import("../src/sum.js");
  assert.equal(typeof mod.sum, "function");
  assert.equal("default" in mod, false);
});
