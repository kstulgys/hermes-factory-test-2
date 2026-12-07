// Letters that NFKD does not decompose, mapped to their usual Latin spelling.
const LETTER_MAP = {
  "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "đ": "d",
  "ð": "d", "þ": "th", "ł": "l", "ı": "i",
};
const LETTER_PATTERN = new RegExp(`[${Object.keys(LETTER_MAP).join("")}]`, "g");

// The result is not guaranteed to be a valid Slug (see GLOSSARY.md): it may be empty, longer than 64 characters, or the reserved "links"; callers that need a Slug must check it.
export function slugify(text) {
  if (typeof text !== "string") {
    throw new TypeError("slugify: text must be a string");
  }
  const folded = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const lowered = folded
    .toLowerCase()
    .replace(LETTER_PATTERN, (c) => LETTER_MAP[c]);
  const words = lowered.match(/[a-z0-9]+/g) ?? [];
  return words.join("-");
}
