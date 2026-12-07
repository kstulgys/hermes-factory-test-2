function assertNonNegativeNumber(value, label) {
  if (typeof value !== "number") {
    throw new TypeError(`${label} must be a number`);
  }
  if (Number.isNaN(value) || value < 0 || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a non-negative finite number`);
  }
}

export function formatDuration(ms) {
  assertNonNegativeNumber(ms, "formatDuration: ms");
  const total = Math.floor(ms / 1000);
  const parts = [
    ["d", Math.floor(total / 86400)],
    ["h", Math.floor((total % 86400) / 3600)],
    ["m", Math.floor((total % 3600) / 60)],
    ["s", total % 60],
  ];
  const first = parts.findIndex(([, n]) => n !== 0);
  if (first === -1) return "0s";
  return parts
    .slice(first, first + 2)
    .filter(([, n], i) => i === 0 || n !== 0)
    .map(([u, n]) => `${n}${u}`)
    .join(" ");
}
