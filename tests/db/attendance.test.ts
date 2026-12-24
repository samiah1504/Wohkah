/**
 * Phase 4: clock in and out. The database accepts a clock action only inside
 * an approved work location with an accurate enough reading, after the
 * location notice, once per day, and never twice for the same request.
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

// Ikeja shop: 6.6018, 3.3515. About 0.0009° of latitude is 100 m.
const SHOP = { lat: 6.6018, lng: 3.3515 };

describe("attendance", () => {
  let owner: { id: string };
  let company: Company;
  let staff: { id: string; memberId: string };
  let colleague: { id: string; memberId: string };
  let staffId: string;
  let colleagueId: string;

  async function linkStaff(member: { memberId: string }, first: string) {
    const id = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.employees (company_id, first_name, last_name) values ($1, $2, 'Clock') returning id",
        [company.id, first],
      );
      return r.rows[0]!.id;
    });
    await asAdmin((db) =>
      db.query("update public.employees set member_id = $1 where id = $2", [member.memberId, id]),
    );
    return id;
  }

  function clock(
    userId: string,
    action: "in" | "out",
    pos: { lat: number; lng: number },
    accuracy = 15,
    requestId = randomUUID(),
  ) {
    return asUser({ userId }, (db) =>
      db.query<{ r: Record<string, unknown> }>(
        "select public.clock_attendance($1, $2, $3, $4, $5, $6) as r",
        [company.id, action, pos.lat, pos.lng, accuracy, requestId],
      ),
    );
  }

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Clock Shop");
    await setPlan(company.id, "free");
    staff = await addMember(company, owner.id, ["employee"]);
    colleague = await addMember(company, owner.id, ["employee"]);
    staffId = await linkStaff(staff, "Bola");
    colleagueId = await linkStaff(colleague, "Kemi");
    await asUser({ userId: owner.id }, (db) =>
      db.query(
        "insert into public.work_locations (company_id, name, latitude, longitude, radius_m) values ($1, 'Ikeja shop', $2, $3, 100)",
        [company.id, SHOP.lat, SHOP.lng],
      ),
    );
  });

  it("needs the location notice first", async () => {
    await expectDbError(clock(staff.id, "in", SHOP), /location_notice_required/);
    for (const u of [staff, colleague]) {
      await asUser({ userId: u.id }, (db) =>
        db.query("select public.accept_location_notice($1)", [company.id]),
      );
    }
  });

  it("refuses outside the work location and inaccurate readings", async () => {
    await expectDbError(
      clock(staff.id, "in", { lat: SHOP.lat + 0.005, lng: SHOP.lng }),
      /not_at_work_location:5\d\d:Ikeja shop/,
    );
    await expectDbError(clock(staff.id, "in", SHOP, 250), /location_not_accurate:250/);
    // Nothing was recorded for refused attempts.
    const n = await asAdmin((db) =>
      db.query("select count(*)::int as n from public.attendance_events where employee_id = $1", [
        staffId,
      ]),
    );
    expect(n.rows[0]!.n).toBe(0);
  });

  it("clocks in once, counts a retried request once, and clocks out", async () => {
    const req = randomUUID();
    const first = await clock(staff.id, "in", { lat: SHOP.lat + 0.0003, lng: SHOP.lng }, 15, req);
    expect(first.rows[0]!.r).toMatchObject({
      action: "in",
      location: "Ikeja shop",
      repeated: false,
    });
    expect(Number(first.rows[0]!.r.distance_m)).toBeGreaterThan(25);
    const again = await clock(staff.id, "in", SHOP, 15, req);
    expect(again.rows[0]!.r).toMatchObject({ repeated: true });
    await expectDbError(clock(staff.id, "in", SHOP), /already_clocked_in/);
    await clock(staff.id, "out", SHOP);
    await expectDbError(clock(staff.id, "out", SHOP), /not_clocked_in/);
    await expectDbError(clock(staff.id, "in", SHOP), /already_clocked_out_today/);

    const rec = await asUser({ userId: staff.id }, (db) =>
      db.query(
        "select status, source, work_date is not null as dated from public.attendance_records where employee_id = $1",
        [staffId],
      ),
    );
    expect(rec.rows).toEqual([{ status: "closed", source: "clock", dated: true }]);
  });

  it("shows attendance only to the staff member and people allowed to see it", async () => {
    await clock(colleague.id, "in", SHOP);
    const mine = await asUser({ userId: staff.id }, (db) =>
      db.query("select employee_id from public.attendance_records where company_id = $1", [
        company.id,
      ]),
    );
    expect(mine.rows.map((r) => r.employee_id)).toEqual([staffId]);
    const all = await asUser({ userId: owner.id }, (db) =>
      db.query("select 1 from public.attendance_records where company_id = $1", [company.id]),
    );
    expect(all.rowCount).toBe(2);
    // No direct writes.
    await expectDbError(
      asUser({ userId: staff.id }, (db) =>
        db.query(
          "update public.attendance_records set clock_in_at = now() - interval '3 hours' where employee_id = $1",
          [staffId],
        ),
      ),
      /permission denied/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "insert into public.attendance_records (company_id, employee_id, work_date, clock_in_at) values ($1, $2, current_date - 5, now())",
          [company.id, staffId],
        ),
      ),
      /permission denied/,
    );
  });

  it("lets a manager record a day by hand, with a reason, but not their own", async () => {
    await expectDbError(
      asUser({ userId: staff.id }, (db) =>
        db.query(
          "select public.record_attendance_manually($1, current_date - 1, now() - interval '30 hours', now() - interval '22 hours', 'Phone broken')",
          [colleagueId],
        ),
      ),
      /access to this staff member/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "select public.record_attendance_manually($1, current_date - 1, now() - interval '30 hours', now() - interval '22 hours', ' ')",
          [staffId],
        ),
      ),
      /attendance_note_required/,
    );
    await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select public.record_attendance_manually($1, current_date - 1, now() - interval '30 hours', now() - interval '22 hours', 'Phone broken')",
        [staffId],
      ),
    );
    const r = await asAdmin((db) =>
      db.query(
        "select source, status, note from public.attendance_records where employee_id = $1 and work_date = current_date - 1",
        [staffId],
      ),
    );
    expect(r.rows[0]).toEqual({ source: "manual", status: "closed", note: "Phone broken" });
  });

  it("closes records left open and keeps events append-only", async () => {
    await asAdmin(async (db) => {
      await db.query(
        "update public.attendance_records set clock_in_at = now() - interval '21 hours' where employee_id = $1 and status = 'open'",
        [colleagueId],
      );
      const n = await db.query<{ n: number }>("select app.close_stale_attendance() as n");
      expect(n.rows[0]!.n).toBeGreaterThanOrEqual(1);
      const r = await db.query(
        "select status, flags from public.attendance_records where employee_id = $1",
        [colleagueId],
      );
      expect(r.rows[0]).toMatchObject({ status: "missed_clock_out", flags: ["missed_clock_out"] });
    });
    await expectDbError(
      asAdmin((db) =>
        db.query("delete from public.attendance_events where employee_id = $1", [staffId]),
      ),
      /append-only|not allowed|cannot/i,
    );
  });

  it("keeps attendance inside the business", async () => {
    const other = await createUser();
    const otherCo = await createCompany(other.id, "Other Clock Co");
    const seen = await asUser({ userId: other.id }, (db) =>
      db.query("select 1 from public.attendance_records where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
    expect(otherCo.id).toBeTruthy();
  });

  it("only uses a branch's work locations for staff of that branch", async () => {
    await setPlan(company.id, "starter");
    const extra = await addMember(company, owner.id, ["employee"]);
    const extraId = await linkStaff(extra, "Sade");
    await asUser({ userId: extra.id }, (db) =>
      db.query("select public.accept_location_notice($1)", [company.id]),
    );
    await asUser({ userId: owner.id }, async (db) => {
      const b = await db.query<{ id: string }>(
        "insert into public.branches (company_id, name) values ($1, 'Lekki') returning id",
        [company.id],
      );
      const other = await db.query<{ id: string }>(
        "insert into public.branches (company_id, name) values ($1, 'Yaba') returning id",
        [company.id],
      );
      await db.query("update public.work_locations set branch_id = $1 where company_id = $2", [
        b.rows[0]!.id,
        company.id,
      ]);
      await db.query("update public.employees set branch_id = $1 where id = $2", [
        other.rows[0]!.id,
        extraId,
      ]);
    });
    await expectDbError(clock(extra.id, "in", SHOP), /no_work_location/);
  });
});
