const UNITS = ["B", "kB", "MB", "GB", "TB", "PB"];

function assertNonNegativeNumber(value, label) {
  if (typeof value !== "number") {
    throw new TypeError(`${label} must be a number`);
  }
  if (Number.isNaN(value) || value < 0 || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a non-negative finite number`);
  }
}

export function formatBytes(bytes) {
  assertNonNegativeNumber(bytes, "formatBytes: bytes");
  let i = 0;
  while (i < UNITS.length - 1 && bytes >= 1000 ** (i + 1)) i++;
  let n = Math.round((bytes / 1000 ** i) * 10) / 10;
  if (n >= 1000 && i < UNITS.length - 1) {
    i++;
    n = Math.round((bytes / 1000 ** i) * 10) / 10;
  }
  return `${n} ${UNITS[i]}`;
}
