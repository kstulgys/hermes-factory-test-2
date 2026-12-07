import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes, formatDuration } from "../src/format.js";

test("formatBytes shows values under 1000 in bytes", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(999), "999 B");
});

test("formatBytes uses decimal units with at most one decimal and no trailing .0", () => {
  assert.equal(formatBytes(1000), "1 kB");
  assert.equal(formatBytes(1500), "1.5 kB");
  assert.equal(formatBytes(1234), "1.2 kB");
  assert.equal(formatBytes(2000000), "2 MB");
});

test("formatBytes rounds to the nearest tenth", () => {
  assert.equal(formatBytes(1250), "1.3 kB");
  assert.equal(formatBytes(1240), "1.2 kB");
});

test("formatBytes moves a value that rounds to 1000 to the next unit", () => {
  assert.equal(formatBytes(999949), "999.9 kB");
  assert.equal(formatBytes(999950), "1 MB");
});

test("formatBytes carries to the next unit at GB too", () => {
  assert.equal(formatBytes(999949999), "999.9 MB");
  assert.equal(formatBytes(999950000), "1 GB");
});

test("formatBytes covers each unit up to PB and stays in PB above", () => {
  assert.equal(formatBytes(1e9), "1 GB");
  assert.equal(formatBytes(1e12), "1 TB");
  assert.equal(formatBytes(1e15), "1 PB");
  assert.equal(formatBytes(1500000000000000000), "1500 PB");
});

test("formatBytes accepts a fractional byte count and -0", () => {
  assert.equal(formatBytes(1.5), "1.5 B");
  assert.equal(formatBytes(-0), "0 B");
});

test("formatBytes rejects a non-number with a TypeError", () => {
  for (const bad of ["5", undefined, 10n]) {
    assert.throws(() => formatBytes(bad), {
      name: "TypeError",
      message: "formatBytes: bytes must be a number",
    });
  }
});

test("formatBytes rejects negative, NaN and infinite numbers with a RangeError", () => {
  for (const bad of [-1, NaN, Infinity, -Infinity]) {
    assert.throws(() => formatBytes(bad), {
      name: "RangeError",
      message: "formatBytes: bytes must be a non-negative finite number",
    });
  }
});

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
