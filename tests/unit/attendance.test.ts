import { describe, expect, it } from "vitest";
import { durationLabel, FLAG_LABELS, LOCATION_NOTICE, NOTICE_VERSION } from "@/lib/copy/attendance";
import { userMessageFor } from "@/lib/errors";
import { zonedInstant } from "@/lib/dates";
import { monthRange, shiftMonth, summarise, type AttendanceRecord } from "@/modules/attendance/lib";

const rec = (over: Partial<AttendanceRecord>): AttendanceRecord => ({
  id: "r",
  employee_id: "e",
  work_date: "2026-12-01",
  clock_in_at: "2026-12-01T07:00:00Z",
  clock_out_at: "2026-12-01T16:30:00Z",
  in_location_id: null,
  out_location_id: null,
  status: "closed",
  source: "clock",
  flags: [],
  note: null,
  in_photo_path: null,
  out_photo_path: null,
  ...over,
});

describe("attendance helpers", () => {
  it("summarises a month", () => {
    const s = summarise([
      rec({}),
      rec({ id: "2", source: "manual", clock_out_at: "2026-12-01T15:00:00Z" }),
      rec({ id: "3", status: "missed_clock_out", clock_out_at: null, flags: ["missed_clock_out"] }),
    ]);
    expect(s).toMatchObject({ daysWorked: 3, manual: 1, missedClockOut: 1, flagged: 1 });
    expect(durationLabel(s.totalMs)).toBe("17 h 30 min");
    expect(durationLabel(s.averageMs)).toBe("8 h 45 min");
  });

  it("works out months", () => {
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("turns a business's local time into an instant", () => {
    expect(zonedInstant("2026-12-24", "08:00", "Africa/Lagos")).toBe("2026-12-24T07:00:00.000Z");
  });

  it("explains refusals in plain words", () => {
    expect(userMessageFor({ message: "not_at_work_location:1112:Ikeja shop" })).toBe(
      "You're not at an approved work location. You're about 1,112 m from Ikeja shop. Move closer and try again, or ask your manager.",
    );
    expect(userMessageFor({ message: "location_not_accurate:250" })).toMatch(/about 250 m/);
    expect(userMessageFor({ message: "already_clocked_in" })).toBe("You're already clocked in.");
    expect(userMessageFor({ message: "not_clocked_in" })).toBe("You're not clocked in.");
  });

  it("keeps the notice honest", () => {
    expect(NOTICE_VERSION).toBe(1);
    const text = LOCATION_NOTICE.points.join(" ");
    expect(text).toContain("only checked when you clock in or out");
    expect(text).not.toMatch(/tamper|guarantee|cannot be faked/i);
    expect(Object.keys(FLAG_LABELS)).toContain("missed_clock_out");
  });
});

describe("attendance reports", () => {
  it("counts absences, lateness and overtime per person", async () => {
    const { buildReport, latenessByWeek } = await import("@/modules/attendance/lib");
    const records = [
      rec({
        id: "a",
        employee_id: "e1",
        work_date: "2026-12-01",
        flags: ["late"],
        late_minutes: 20,
      }),
      rec({
        id: "b",
        employee_id: "e1",
        work_date: "2026-12-02",
        overtime_minutes: 45,
        source: "manual",
      }),
    ];
    const expected = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((d) => ({
      employee_id: "e1",
      work_date: d,
      scheduled: true,
    }));
    const [row] = buildReport(["e1"], records, expected, "2026-12-04");
    expect(row).toMatchObject({
      daysWorked: 2,
      scheduledDays: 4,
      absences: 1, // 3 Dec; 4 Dec is today
      lateDays: 1,
      lateMinutes: 20,
      overtimeMinutes: 45,
      byHand: 1,
    });
    expect(latenessByWeek(records, "2026-12-01", "2026-12-13")).toEqual([
      { week: "2026-11-30", late: 1, days: 2 },
      { week: "2026-12-07", late: 0, days: 0 },
    ]);
  });
});
