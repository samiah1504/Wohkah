/** Attendance helpers shared by server code, components and tests. */
export type AttendanceRecord = {
  id: string;
  employee_id: string;
  work_date: string;
  clock_in_at: string;
  clock_out_at: string | null;
  in_location_id: string | null;
  out_location_id: string | null;
  status: string;
  source: string;
  flags: string[];
  note: string | null;
  in_photo_path: string | null;
  out_photo_path: string | null;
};

export type MonthSummary = {
  daysWorked: number;
  totalMs: number;
  averageMs: number;
  manual: number;
  missedClockOut: number;
  flagged: number;
};

export function summarise(records: AttendanceRecord[]): MonthSummary {
  const closed = records.filter((r) => r.clock_out_at);
  const totalMs = closed.reduce(
    (sum, r) => sum + (new Date(r.clock_out_at!).getTime() - new Date(r.clock_in_at).getTime()),
    0,
  );
  return {
    daysWorked: records.length,
    totalMs,
    averageMs: closed.length ? totalMs / closed.length : 0,
    manual: records.filter((r) => r.source === "manual").length,
    missedClockOut: records.filter((r) => r.status === "missed_clock_out").length,
    flagged: records.filter((r) => r.flags.length > 0).length,
  };
}

/** First and last day of a YYYY-MM month. */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
