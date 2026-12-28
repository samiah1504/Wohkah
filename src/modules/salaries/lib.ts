/** Pure salary helpers (no server imports), shared by pages and unit tests. Money is integer kobo. */

const NAIRA = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₦187,654.33 from 18765433 kobo. */
export function formatNaira(kobo: number): string {
  const sign = kobo < 0 ? "-" : "";
  return `${sign}₦${NAIRA.format(Math.abs(kobo) / 100)}`;
}

/**
 * Kobo from what someone typed: "150000", "150,000.50", "₦1,234.5". Returns null
 * for anything that isn't a positive amount with at most 2 decimal places.
 */
export function parseNaira(input: string): number | null {
  const cleaned = input.replace(/[₦,\s]/g, "").replace(/^NGN/i, "");
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const kobo = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return kobo > 0 ? kobo : null;
}

/** The first day of a month, as YYYY-MM-01. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** "December 2026" from 2026-12-01. */
export function monthLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The month before or after (YYYY-MM-01). */
export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

export type SalaryLine = { item_id: string; amount_kobo: number };
export type PayItem = { id: string; name: string; kind: "earning" | "deduction" };

/** Gross, deductions and take-home pay for a salary's lines. */
export function salaryTotals(lines: SalaryLine[], items: PayItem[]) {
  const kind = new Map(items.map((i) => [i.id, i.kind]));
  let gross = 0;
  let deductions = 0;
  for (const l of lines) {
    if (kind.get(l.item_id) === "earning") gross += l.amount_kobo;
    else deductions += l.amount_kobo;
  }
  return { gross, deductions, net: gross - deductions };
}

/** Change in kobo and percent between two months, for comparisons. */
export function change(before: number, after: number) {
  const diff = after - before;
  const percent = before === 0 ? null : Math.round((diff / before) * 1000) / 10;
  return { diff, percent };
}
