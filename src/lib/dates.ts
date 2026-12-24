/**
 * Business dates are interpreted in the company's time zone, not the server's
 * (servers run in UTC; Lagos is UTC+1).
 */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatDate(
  isoDate: string,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
) {
  // Plain dates (YYYY-MM-DD) are calendar dates: format them in UTC to avoid shifting.
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
}

export function formatDateTime(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
}

/** Milliseconds from now until an ISO timestamp (negative once it has passed). */
export function msUntil(iso: string, now: Date = new Date()): number {
  return new Date(iso).getTime() - now.getTime();
}

/** Whole days left until an ISO timestamp, rounded up, never below zero. */
export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil(msUntil(iso, now) / 86_400_000));
}

/** Local wall-clock date and time in the business's time zone, as an instant. */
export function zonedInstant(date: string, time: string, timeZone: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess.getTime() - (asLocal - guess.getTime())).toISOString();
}
