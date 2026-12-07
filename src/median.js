export function median(numbers) {
  if (numbers == null || typeof numbers[Symbol.iterator] !== "function") {
    throw new TypeError("median: numbers must be iterable");
  }
  // Read the input once: a generator can be consumed only once.
  numbers = Array.from(numbers);
  for (const n of numbers) {
    if (typeof n !== "number") {
      throw new TypeError("median: every element must be a number");
    }
  }
  for (const n of numbers) {
    if (Number.isNaN(n)) {
      throw new RangeError("median: no element may be NaN");
    }
  }
  if (numbers.length === 0) {
    throw new RangeError("median: numbers must not be empty");
  }
  // Compare with < / >, not a - b: Infinity - Infinity is NaN.
  const sorted = [...numbers].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}