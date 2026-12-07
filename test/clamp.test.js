import { test } from "node:test";
import assert from "node:assert/strict";
import { clamp } from "../src/clamp.js";

test("returns value when within range", () => {
  assert.equal(clamp(5, 0, 10), 5);
});

test("returns min when below range", () => {
  assert.equal(clamp(-5, 0, 10), 0);
});

test("returns max when above range", () => {
  assert.equal(clamp(15, 0, 10), 10);
});

test("bounds are inclusive and min === max is allowed", () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(3, 3, 3), 3);
  assert.equal(clamp(9, 3, 3), 3);
});

test("works with negatives and fractions", () => {
  assert.equal(clamp(-7.5, -5, -1), -5);
  assert.equal(clamp(-0.25, -1, 1), -0.25);
  assert.equal(clamp(0.75, 0.1, 0.5), 0.5);
});

test("accepts infinite bounds and values", () => {
  assert.equal(clamp(5, -Infinity, Infinity), 5);
  assert.equal(clamp(5, -Infinity, 3), 3);
  assert.equal(clamp(-5, 0, Infinity), 0);
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});

test("throws RangeError when min is larger than max", () => {
  assert.throws(() => clamp(5, 10, 0), {
    name: "RangeError",
    message: "clamp: min must not be larger than max",
  });
});

test("throws RangeError when any argument is NaN", () => {
  const expected = {
    name: "RangeError",
    message: "clamp: value, min and max must not be NaN",
  };
  assert.throws(() => clamp(NaN, 0, 10), expected);
  assert.throws(() => clamp(5, NaN, 10), expected);
  assert.throws(() => clamp(5, 0, NaN), expected);
  assert.throws(() => clamp(NaN, 10, 0), expected);
});

test("throws TypeError when any argument is not a number", () => {
  const expected = {
    name: "TypeError",
    message: "clamp: value, min and max must be numbers",
  };
  assert.throws(() => clamp("5", 0, 10), expected);
  assert.throws(() => clamp(5, undefined, 10), expected);
  assert.throws(() => clamp(5, 0, null), expected);
  assert.throws(() => clamp(NaN, "0", 10), expected);
  assert.throws(() => clamp(5, 10n, 20), expected);
});
