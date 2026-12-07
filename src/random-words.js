import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";

let wordList;

function loadWordList() {
  if (!wordList) {
    wordList = readFileSync(new URL("./words.txt", import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
  }
  return wordList;
}

export function randomWords(count) {
  if (typeof count !== "number") {
    throw new TypeError("randomWords: count must be a number");
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("randomWords: count must be a non-negative integer");
  }
  if (count === 0) return "";
  const words = loadWordList();
  if (words.length === 0) throw new Error("randomWords: the word list is empty");
  return Array.from({ length: count }, () => words[randomInt(words.length)]).join("-");
}
