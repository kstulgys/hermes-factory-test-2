// Turns the raw UNUSED_AFTER_DAYS environment value (string or undefined) into a number of days.
// Returns { days } or { error } with a one-line message.
export function parseUnusedAfterDays(raw) {
  if (raw === undefined || raw === '') return { days: 90 };
  if (/^[0-9]+$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 36500) return { days: Number(raw) };
  return {
    error: `Invalid UNUSED_AFTER_DAYS ${JSON.stringify(raw)}: use a whole number of days from 1 to 36500, or leave UNUSED_AFTER_DAYS unset for 90.`,
  };
}
