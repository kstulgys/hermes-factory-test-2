// Turns the raw PORT environment value (string or undefined) into a port.
// Returns { port } or { error } with a one-line message.
export function parsePort(raw) {
  if (raw === undefined || raw === '') return { port: 3000 };
  if (/^[0-9]+$/.test(raw) && Number(raw) <= 65535) return { port: Number(raw) };
  return {
    error: `Invalid PORT ${JSON.stringify(raw)}: use a whole number from 0 to 65535, or leave PORT unset for 3000.`,
  };
}
