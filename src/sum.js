export function sum(numbers) {
  if (!Array.isArray(numbers)) {
    throw new TypeError("sum: numbers must be an array");
  }
  for (const n of numbers) {
    if (typeof n !== "number") {
      throw new TypeError("sum: every element must be a number");
    }
  }
  for (const n of numbers) {
    if (Number.isNaN(n)) {
      throw new RangeError("sum: no element may be NaN");
    }
  }
  let total = 0;
  for (const n of numbers) total += n;
  return total;
}
