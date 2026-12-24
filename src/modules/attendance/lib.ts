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
  late_minutes?: number | null;
  early_minutes?: number | null;
  overtime_minutes?: number | null;
  break_minutes?: number;
  expected_start?: string | null;
  expected_end?: string | null;
};

export type MonthSummary = {
  daysWorked: number;
  totalMs: number;
  averageMs: number;
  manual: number;
  missedClockOut: number;
  flagged: number;
  lateDays: number;
  overtimeMinutes: number;
};

/** Time worked on a record, less breaks; still running when clocked in. */
export function workedMs(r: AttendanceRecord, now = Date.now()): number | null {
  const end = r.clock_out_at
    ? new Date(r.clock_out_at).getTime()
    : r.status === "open"
      ? now
      : null;
  if (end === null) return null;
  return Math.max(0, end - new Date(r.clock_in_at).getTime() - (r.break_minutes ?? 0) * 60_000);
}

export function summarise(records: AttendanceRecord[]): MonthSummary {
  const closed = records.filter((r) => r.clock_out_at);
  const totalMs = closed.reduce((sum, r) => sum + (workedMs(r) ?? 0), 0);
  return {
    daysWorked: records.length,
    totalMs,
    averageMs: closed.length ? totalMs / closed.length : 0,
    manual: records.filter((r) => r.source === "manual").length,
    missedClockOut: records.filter((r) => r.status === "missed_clock_out").length,
    flagged: records.filter((r) => r.flags.length > 0).length,
    lateDays: records.filter((r) => r.flags.includes("late")).length,
    overtimeMinutes: records.reduce((sum, r) => sum + (r.overtime_minutes ?? 0), 0),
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

/** YYYY-MM-DD plus n days. */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The Monday of the week a date falls in. */
export function weekStart(date: string) {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

/** "08:00:00" → "08:00". */
export function hhmm(time: string | null | undefined) {
  return time ? time.slice(0, 5) : "";
}

export type ExpectedDayLite = {
  employee_id: string;
  work_date: string;
  scheduled: boolean;
};

export type ReportRow = {
  employeeId: string;
  daysWorked: number;
  scheduledDays: number;
  absences: number;
  workedMs: number;
  lateDays: number;
  lateMinutes: number;
  leftEarlyDays: number;
  overtimeMinutes: number;
  byHand: number;
};

/**
 * One row per staff member over a period. An absence is a scheduled day
 * before today with no record (days on leave aren't known yet: see Phase 5).
 */
export function buildReport(
  employeeIds: string[],
  records: AttendanceRecord[],
  expected: ExpectedDayLite[],
  today: string,
): ReportRow[] {
  return employeeIds.map((id) => {
    const mine = records.filter((r) => r.employee_id === id);
    const worked = new Set(mine.map((r) => r.work_date));
    const scheduled = expected.filter((e) => e.employee_id === id && e.scheduled);
    return {
      employeeId: id,
      daysWorked: mine.length,
      scheduledDays: scheduled.length,
      absences: scheduled.filter((e) => e.work_date < today && !worked.has(e.work_date)).length,
      workedMs: mine.reduce((sum, r) => sum + (r.clock_out_at ? (workedMs(r) ?? 0) : 0), 0),
      lateDays: mine.filter((r) => r.flags.includes("late")).length,
      lateMinutes: mine.reduce((sum, r) => sum + (r.late_minutes ?? 0), 0),
      leftEarlyDays: mine.filter((r) => r.flags.includes("left_early")).length,
      overtimeMinutes: mine.reduce((sum, r) => sum + (r.overtime_minutes ?? 0), 0),
      byHand: mine.filter((r) => r.source !== "clock").length,
    };
  });
}

/** Late arrivals per week (weeks start on Monday), oldest first. */
export function latenessByWeek(records: AttendanceRecord[], from: string, to: string) {
  const weeks: { week: string; late: number; days: number }[] = [];
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const inWeek = records.filter((r) => r.work_date >= w && r.work_date <= end);
    weeks.push({
      week: w,
      late: inWeek.filter((r) => r.flags.includes("late")).length,
      days: inWeek.length,
    });
  }
  return weeks;
}
