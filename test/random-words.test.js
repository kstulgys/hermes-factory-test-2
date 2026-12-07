import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomWords } from "../src/random-words.js";

const wordList = readFileSync(new URL("../src/words.txt", import.meta.url), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l !== "");

test("0 words gives an empty string", () => {
  assert.equal(randomWords(0), "");
});

test("1 word is a single entry of the list", () => {
  assert.ok(wordList.includes(randomWords(1)));
});

test("5 words are list entries joined with dashes", () => {
  const result = randomWords(5);
  if (wordList.every((w) => !w.includes("-"))) {
    const parts = result.split("-");
    assert.equal(parts.length, 5);
    assert.ok(parts.every((p) => wordList.includes(p)));
  } else {
    // Entries contain dashes: check the length bounds of 5 entries plus 4 separators.
    const lengths = wordList.map((w) => w.length);
    assert.ok(result.length >= 5 * Math.min(...lengths) + 4);
    assert.ok(result.length <= 5 * Math.max(...lengths) + 4);
  }
});

test("a count larger than the list works (repeats allowed)", () => {
  const n = wordList.length * 3;
  const parts = randomWords(n).split("-");
  assert.equal(parts.length, n);
  assert.ok(parts.every((p) => wordList.includes(p)));
});

test("many calls do not all give the same result", (t) => {
  if (new Set(wordList).size < 2) return t.skip("needs two distinct entries");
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

test("calling with no argument throws a TypeError", () => {
  assert.throws(
    () => randomWords(),
    { name: "TypeError", message: "randomWords: count must be a number" },
  );
});

test("a negative, fractional, NaN or infinite count throws a RangeError", () => {
  for (const bad of [-1, 1.5, NaN, Infinity]) {
    assert.throws(
      () => randomWords(bad),
      { name: "RangeError", message: "randomWords: count must be a non-negative integer" },
    );
  }
});
