/**
 * Phase 4 (Starter): working hours, rosters, shift swaps, breaks, late and
 * early flags, and correction requests.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asAdmin,
  asUser,
  createCompany,
  createUser,
  expectDbError,
  pool,
  setPlan,
  type Company,
} from "./helpers";

afterAll(() => pool.end());

const SHOP = { lat: 6.6018, lng: 3.3515 };
// Fixed past and future days (Lagos is UTC+1 all year).
const PAST = "2026-12-01"; // a Tuesday
const FUTURE = "2099-06-02"; // a Tuesday

describe("schedules", () => {
  let owner: { id: string };
  let company: Company;
  let a: { id: string; memberId: string };
  let b: { id: string; memberId: string };
  let aId: string;
  let bId: string;

  async function linkStaff(member: { memberId: string }, first: string) {
    const id = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.employees (company_id, first_name, last_name) values ($1, $2, 'Roster') returning id",
        [company.id, first],
      );
      return r.rows[0]!.id;
    });
    await asAdmin((db) =>
      db.query("update public.employees set member_id = $1 where id = $2", [member.memberId, id]),
    );
    return id;
  }

  const asOwner = <T>(fn: Parameters<typeof asUser<T>>[1]) => asUser<T>({ userId: owner.id }, fn);

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Roster Shop");
    await setPlan(company.id, "free");
    a = await addMember(company, owner.id, ["employee"]);
    b = await addMember(company, owner.id, ["employee"]);
    aId = await linkStaff(a, "Ada");
    bId = await linkStaff(b, "Bayo");
    await asAdmin((db) =>
      db.query("update public.companies set timezone = 'Africa/Lagos' where id = $1", [company.id]),
    );
    await asOwner((db) =>
      db.query(
        "insert into public.work_locations (company_id, name, latitude, longitude, radius_m) values ($1, 'Shop', $2, $3, 100)",
        [company.id, SHOP.lat, SHOP.lng],
      ),
    );
    for (const u of [a, b]) {
      await asUser({ userId: u.id }, (db) =>
        db.query("select public.accept_location_notice($1)", [company.id]),
      );
    }
  });

  it("keeps rosters, hours and breaks to Starter and above", async () => {
    await expectDbError(
      asOwner((db) =>
        db.query(
          "insert into public.shifts (company_id, employee_id, work_date, start_time, end_time) values ($1, $2, $3, '09:00', '17:00')",
          [company.id, aId, FUTURE],
        ),
      ),
      /row-level security/,
    );
    await setPlan(company.id, "starter");
  });

  it("works out the expected day: roster, then holiday, then own hours, then the business", async () => {
    await asOwner(async (db) => {
      await db.query(
        "insert into public.shifts (company_id, employee_id, work_date, start_time, end_time) values ($1, $2, $3, '10:00', '18:00')",
        [company.id, aId, PAST],
      );
      await db.query(
        "insert into public.staff_work_hours (company_id, employee_id, working_days, start_time, end_time) values ($1, $2, '{2,3}', '07:00', '15:00')",
        [company.id, bId],
      );
      await db.query(
        "insert into public.public_holidays (company_id, holiday_date, name) values ($1, '2026-12-02', 'Test day')",
        [company.id],
      );
    });
    const r = await asOwner((db) =>
      db.query<{
        employee_id: string;
        work_date: string;
        scheduled: boolean;
        source: string;
        starts: string;
      }>(
        `select employee_id, work_date::text, scheduled, source, to_char(starts_at at time zone 'Africa/Lagos', 'HH24:MI') as starts
         from public.expected_days($1, '2026-12-01', '2026-12-03') order by work_date`,
        [company.id],
      ),
    );
    const pick = (id: string, d: string) =>
      r.rows.find((x) => x.employee_id === id && x.work_date === d);
    expect(pick(aId, PAST)).toMatchObject({ scheduled: true, source: "shift", starts: "10:00" });
    expect(pick(bId, PAST)).toMatchObject({ scheduled: true, source: "hours", starts: "07:00" });
    expect(pick(aId, "2026-12-02")).toMatchObject({ scheduled: false, source: "holiday" });
    expect(pick(aId, "2026-12-03")).toMatchObject({
      scheduled: true,
      source: "business",
      starts: "08:00",
    });
    expect(pick(bId, "2026-12-03")).toMatchObject({ scheduled: false, source: "day_off" }); // a Thursday
    // A staff member sees only their own expected days.
    const own = await asUser({ userId: a.id }, (db) =>
      db.query(
        "select distinct employee_id from public.expected_days($1, '2026-12-01', '2026-12-03')",
        [company.id],
      ),
    );
    expect(own.rows).toEqual([{ employee_id: aId }]);
  });

  it("flags late arrival and leaving early against the roster", async () => {
    await asOwner((db) =>
      db.query(
        "select public.record_attendance_manually($1, $2, '2026-12-01 10:30+01', '2026-12-01 17:00+01', 'Phone off')",
        [aId, PAST],
      ),
    );
    const r = await asAdmin((db) =>
      db.query(
        "select flags, late_minutes, early_minutes, overtime_minutes from public.attendance_records where employee_id = $1 and work_date = $2",
        [aId, PAST],
      ),
    );
    expect(r.rows[0]).toMatchObject({
      late_minutes: 30,
      early_minutes: 60,
      overtime_minutes: null,
    });
    expect(r.rows[0]!.flags).toEqual(expect.arrayContaining(["late", "left_early"]));
  });

  it("lets staff ask for a correction that a manager approves", async () => {
    const id = await asUser({ userId: b.id }, async (db) => {
      const res = await db.query<{ id: string }>(
        "select public.request_attendance_correction($1, $2, '2026-12-01 07:00+01', '2026-12-01 16:00+01', 'Forgot to clock in') as id",
        [company.id, PAST],
      );
      return res.rows[0]!.id;
    });
    await expectDbError(
      asUser({ userId: b.id }, (db) =>
        db.query(
          "select public.request_attendance_correction($1, $2, '2026-12-01 07:00+01', null, 'Again')",
          [company.id, PAST],
        ),
      ),
      /correction_pending/,
    );
    await expectDbError(
      asUser({ userId: a.id }, (db) =>
        db.query("select public.decide_attendance_correction($1, true, null)", [id]),
      ),
      /correction_not_found/,
    );
    await asOwner((db) =>
      db.query("select public.decide_attendance_correction($1, true, 'OK')", [id]),
    );
    const r = await asUser({ userId: b.id }, (db) =>
      db.query(
        "select source, status, flags, overtime_minutes from public.attendance_records where employee_id = $1 and work_date = $2",
        [bId, PAST],
      ),
    );
    expect(r.rows[0]).toMatchObject({
      source: "correction",
      status: "closed",
      overtime_minutes: 60,
    });
    expect(r.rows[0]!.flags).toContain("corrected");
  });

  it("swaps shifts once the colleague agrees and a manager approves", async () => {
    const [sa, sb] = await asOwner(async (db) => {
      const x = await db.query<{ id: string }>(
        "insert into public.shifts (company_id, employee_id, work_date, start_time, end_time) values ($1, $2, $3, '08:00', '14:00') returning id",
        [company.id, aId, FUTURE],
      );
      const y = await db.query<{ id: string }>(
        "insert into public.shifts (company_id, employee_id, work_date, start_time, end_time) values ($1, $2, $3, '14:00', '20:00') returning id",
        [company.id, bId, FUTURE],
      );
      return [x.rows[0]!.id, y.rows[0]!.id];
    });
    await expectDbError(
      asUser({ userId: b.id }, (db) =>
        db.query("select public.request_shift_swap($1, $2, null, 'x')", [sa, aId]),
      ),
      /shift_not_yours/,
    );
    const req = await asUser({ userId: a.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "select public.request_shift_swap($1, $2, $3, 'Doctor in the morning') as id",
        [sa, bId, sb],
      );
      return r.rows[0]!.id;
    });
    await expectDbError(
      asOwner((db) => db.query("select public.decide_shift_swap($1, true)", [req])),
      /swap_already_answered/,
    );
    await asUser({ userId: b.id }, (db) =>
      db.query("select public.answer_shift_swap($1, true)", [req]),
    );
    await asOwner((db) => db.query("select public.decide_shift_swap($1, true)", [req]));
    const r = await asAdmin((db) =>
      db.query<{ id: string; employee_id: string }>(
        "select id, employee_id from public.shifts where id = any($1)",
        [[sa, sb]],
      ),
    );
    expect(r.rows.find((x) => x.id === sa)!.employee_id).toBe(bId);
    expect(r.rows.find((x) => x.id === sb)!.employee_id).toBe(aId);
    const n = await asAdmin((db) =>
      db.query("select count(*)::int as n from public.notifications where dedupe_key like $1", [
        `swap:${req}:%`,
      ]),
    );
    expect(n.rows[0]!.n).toBeGreaterThanOrEqual(3);
  });

  it("records breaks at the work location and ends one at clock-out", async () => {
    const call = (fn: string, action: string) =>
      asUser({ userId: a.id }, (db) =>
        db.query(`select public.${fn}($1, $2, $3, $4, 10, $5)`, [
          company.id,
          action,
          SHOP.lat,
          SHOP.lng,
          randomUUID(),
        ]),
      );
    await expectDbError(call("attendance_break", "start"), /not_clocked_in/);
    await call("clock_attendance", "in");
    await call("attendance_break", "start");
    await expectDbError(call("attendance_break", "start"), /already_on_break/);
    await call("attendance_break", "end");
    await call("attendance_break", "start");
    await call("clock_attendance", "out");
    const r = await asAdmin((db) =>
      db.query(
        "select count(*)::int as open from public.attendance_breaks where employee_id = $1 and ended_at is null",
        [aId],
      ),
    );
    expect(r.rows[0]!.open).toBe(0);
  });
});
