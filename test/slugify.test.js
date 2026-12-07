import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/slugify.js";

test("throws TypeError when text is not a string", () => {
  const expected = {
    name: "TypeError",
    message: "slugify: text must be a string",
  };
  assert.throws(() => slugify(42), expected);
  assert.throws(() => slugify(null), expected);
  assert.throws(() => slugify(undefined), expected);
});

test("lower-cases words and joins them with a hyphen", () => {
  assert.equal(slugify("Hello World"), "hello-world");
  assert.equal(slugify("Version 2 Release 10"), "version-2-release-10");
});

test("punctuation, whitespace, underscores and hyphens separate words", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("  many   spaces\there\n"), "many-spaces-here");
  assert.equal(slugify("already-a-slug"), "already-a-slug");
  assert.equal(slugify("--a__b--"), "a-b");
});

test("returns empty string when there are no words", () => {
  assert.equal(slugify(""), "");
  assert.equal(slugify("   "), "");
  assert.equal(slugify("!!!"), "");
});

test("non-Latin letters and emoji are dropped", () => {
  assert.equal(slugify("a 🎉 b Жук"), "a-b");
});

test("is idempotent", () => {
  for (const x of ["Hello, World!", "--a__b--", "Crème Brûlée", "!!!", ""]) {
    assert.equal(slugify(slugify(x)), slugify(x));
  }
});

test("folds accents to their base letters", () => {
  assert.equal(slugify("Crème Brûlée"), "creme-brulee");
});
