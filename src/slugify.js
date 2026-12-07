export function slugify(text) {
  if (typeof text !== "string") {
    throw new TypeError("slugify: text must be a string");
  }
  const folded = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const words = folded.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.join("-");
}
