import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomWords } from "../src/random-words.js";

const list = readFileSync(new URL("../src/words.txt", import.meta.url), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l !== "");

test("0 words gives an empty string", () => {
  assert.equal(randomWords(0), "");
});

test("1 word is a single entry of the list", () => {
  assert.ok(list.includes(randomWords(1)));
});

test("5 words are list entries joined with dashes", () => {
  assert.ok(list.every((w) => !w.includes("-")));
  const parts = randomWords(5).split("-");
  assert.equal(parts.length, 5);
  assert.ok(parts.every((p) => list.includes(p)));
});

test("a count larger than the list works (repeats allowed)", () => {
  const n = list.length * 3;
  const parts = randomWords(n).split("-");
  assert.equal(parts.length, n);
  assert.ok(parts.every((p) => list.includes(p)));
});

test("many calls do not all give the same result", () => {
  assert.ok(new Set(list).size >= 2);
  const results = new Set(Array.from({ length: 200 }, () => randomWords(3)));
  assert.ok(results.size > 1);
});

test("a non-number count throws a TypeError", () => {
  for (const bad of ["3", undefined, null, 3n]) {
    assert.throws(
      () => randomWords(bad),
      { name: "TypeError", message: "randomWords: count must be a number" },
    );
  }
});

test("a negative, fractional, NaN or infinite count throws a RangeError", () => {
  for (const bad of [-1, 1.5, NaN, Infinity]) {
    assert.throws(
      () => randomWords(bad),
      { name: "RangeError", message: "randomWords: count must be a non-negative integer" },
    );
  }
});
