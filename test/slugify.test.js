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

test("folds accents to their base letters", () => {
  assert.equal(slugify("Crème Brûlée"), "creme-brulee");
});

test("folds letters that have no decomposition", () => {
  assert.equal(slugify("Straße"), "strasse");
  assert.equal(slugify("Æsir"), "aesir");
  assert.equal(slugify("Søren Kierkegaard"), "soren-kierkegaard");
  assert.equal(slugify("Œuvre"), "oeuvre");
  assert.equal(slugify("Łódź"), "lodz");
  assert.equal(slugify("Þór"), "thor");
  assert.equal(slugify("Ðorđe"), "dorde");
  assert.equal(slugify("Iı"), "ii");
});

const examples = [
  "Hello World", "Version 2 Release 10", "Hello, World!",
  "  many   spaces\there\n", "already-a-slug", "--a__b--", "", "   ", "!!!",
  "a 🎉 b Жук", "Crème Brûlée", "Straße", "Æsir", "Søren Kierkegaard",
  "Œuvre", "Łódź", "Þór", "Ðorđe", "Iı",
];

test("is idempotent", () => {
  for (const x of examples) {
    assert.equal(slugify(slugify(x)), slugify(x));
  }
});
