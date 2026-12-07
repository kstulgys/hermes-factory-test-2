import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDuration } from "../src/format.js";

test("formatDuration shows seconds, rounded down", () => {
  assert.equal(formatDuration(0), "0s");
  assert.equal(formatDuration(999), "0s");
  assert.equal(formatDuration(45000), "45s");
  assert.equal(formatDuration(59999), "59s");
});

test("formatDuration shows the two largest units", () => {
  assert.equal(formatDuration(125000), "2m 5s");
  assert.equal(formatDuration(3780000), "1h 3m");
  assert.equal(formatDuration(3839999), "1h 3m");
  assert.equal(formatDuration(90000000), "1d 1h");
});

test("formatDuration leaves out a zero second part", () => {
  assert.equal(formatDuration(60000), "1m");
  assert.equal(formatDuration(3600000), "1h");
  assert.equal(formatDuration(3605000), "1h");
  assert.equal(formatDuration(86400000), "1d");
});

test("formatDuration has no upper limit on days", () => {
  assert.equal(formatDuration(1036800000), "12d");
});

test("formatDuration rounds a fractional ms value down", () => {
  assert.equal(formatDuration(1999.9), "1s");
});

test("formatDuration rejects a non-number with a TypeError", () => {
  for (const bad of ["5", undefined, 5n]) {
    assert.throws(() => formatDuration(bad), {
      name: "TypeError",
      message: "formatDuration: ms must be a number",
    });
  }
});

test("formatDuration rejects negative, NaN and infinite numbers with a RangeError", () => {
  for (const bad of [-1, NaN, Infinity, -Infinity]) {
    assert.throws(() => formatDuration(bad), {
      name: "RangeError",
      message: "formatDuration: ms must be a non-negative finite number",
    });
  }
});

test("formatDuration treats -0 as 0", () => {
  assert.equal(formatDuration(-0), "0s");
});
