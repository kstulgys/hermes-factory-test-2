import { test } from "node:test";
import assert from "node:assert/strict";
import { median } from "../src/median.js";

test("odd length gives the middle sorted value", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([7]), 7);
});

test("even length gives the mean of the two middle values", () => {
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([1, 3]), 2);
  assert.equal(median([0.5, 1.5]), 1);
});

test("sorts numerically; negatives work", () => {
  assert.equal(median([10, 9, 2]), 9);
  assert.equal(median([1, 2, 10, 20]), 6);
  assert.equal(median([-5, -1, -3]), -3);
});

test("infinities are ordered correctly; opposite pair gives NaN", () => {
  assert.equal(median([1, Infinity, 2]), 2);
  assert.equal(median([Infinity, 1, Infinity]), Infinity);
  assert.equal(median([-Infinity, 1, -Infinity]), -Infinity);
  assert.ok(Number.isNaN(median([-Infinity, Infinity])));
});

test("does not modify the input array", () => {
  const input = [3, 1, 2];
  median(input);
  assert.deepEqual(input, [3, 1, 2]);
});

const notAnArray = {
  name: "TypeError",
  message: "median: numbers must be an array",
};
const notANumber = {
  name: "TypeError",
  message: "median: every element must be a number",
};
const nanError = {
  name: "RangeError",
  message: "median: no element may be NaN",
};
const emptyError = {
  name: "RangeError",
  message: "median: numbers must not be empty",
};

test("non-array argument throws TypeError", () => {
  for (const bad of [5, "1,2", undefined, null, { length: 0 }]) {
    assert.throws(() => median(bad), notAnArray);
  }
});

test("non-number element throws TypeError", () => {
  for (const input of [[1, "1"], [1, undefined], [1, null], [1, 1n], [1, , 3]]) {
    assert.throws(() => median(input), notANumber);
  }
});

test("NaN element throws RangeError; TypeError wins when both present", () => {
  assert.throws(() => median([1, NaN]), nanError);
  assert.throws(() => median([NaN, "1"]), notANumber);
});

test("empty array throws RangeError", () => {
  assert.throws(() => median([]), emptyError);
});

test("median is a named export with no default export", async () => {
  const mod = await import("../src/median.js");
  assert.equal(typeof mod.median, "function");
  assert.equal("default" in mod, false);
});
