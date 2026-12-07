const UNITS = ["B", "kB", "MB", "GB", "TB", "PB"];

function assertNonNegativeNumber(value, label) {
  if (typeof value !== "number") {
    throw new TypeError(`${label} must be a number`);
  }
  if (Number.isNaN(value) || value < 0 || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a non-negative finite number`);
  }
}

function roundToTenth(bytes, i) {
  return Math.round((bytes / 1000 ** i) * 10) / 10;
}

export function formatBytes(bytes) {
  assertNonNegativeNumber(bytes, "formatBytes: bytes");
  let i = 0;
  while (i < UNITS.length - 1 && bytes >= 1000 ** (i + 1)) i++;
  let n = roundToTenth(bytes, i);
  if (n >= 1000 && i < UNITS.length - 1) {
    i++;
    n = roundToTenth(bytes, i);
  }
  return `${n} ${UNITS[i]}`;
}

export function formatDuration(ms) {
  assertNonNegativeNumber(ms, "formatDuration: ms");
  const totalSeconds = Math.floor(ms / 1000);
  const parts = [
    ["d", Math.floor(totalSeconds / 86400)],
    ["h", Math.floor((totalSeconds % 86400) / 3600)],
    ["m", Math.floor((totalSeconds % 3600) / 60)],
    ["s", totalSeconds % 60],
  ];
  const first = parts.findIndex(([, n]) => n !== 0);
  if (first === -1) return "0s";
  return parts
    .slice(first, first + 2)
    .filter(([, n], i) => i === 0 || n !== 0)
    .map(([u, n]) => `${n}${u}`)
    .join(" ");
}
