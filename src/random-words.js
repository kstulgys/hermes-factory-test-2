import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";

let cache;

function loadList() {
  if (!cache) {
    cache = readFileSync(new URL("./words.txt", import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
  }
  return cache;
}

export function randomWords(count) {
  if (typeof count !== "number") {
    throw new TypeError("randomWords: count must be a number");
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("randomWords: count must be a non-negative integer");
  }
  if (count === 0) return "";
  const list = loadList();
  if (list.length === 0) throw new Error("randomWords: the word list is empty");
  return Array.from({ length: count }, () => list[randomInt(list.length)]).join("-");
}
