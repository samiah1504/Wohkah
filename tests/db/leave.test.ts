/**
 * Phase 5: leave. Balances are a ledger with year-start grants (a share for
 * people who start during the year) and carry-over; one approver; days are
 * working days; approved leave isn't an absence.
 */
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

// 1 June 2099 is a Monday.
const Y = 2099;

describe("leave", () => {
  let owner: { id: string };
  let company: Company;
  let a: { id: string; memberId: string };
  let b: { id: string; memberId: string };
  let aId: string;
  let bId: string;
  let annual: string;
  let sick: string;

  async function linkStaff(member: { memberId: string }, first: string, start: string | null) {
    const id = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.employees (company_id, first_name, last_name) values ($1, $2, 'Leave') returning id",
        [company.id, first],
      );
      return r.rows[0]!.id;
    });
    await asAdmin((db) =>
      db.query("update public.employees set member_id = $1, start_date = $2 where id = $3", [
        member.memberId,
        start,
        id,
      ]),
    );
    return id;
  }

  const asOwner = <T>(fn: Parameters<typeof asUser<T>>[1]) => asUser<T>({ userId: owner.id }, fn);

  function request(userId: string, type: string, start: string, end: string, half = false) {
    return asUser({ userId }, async (db) => {
      const r = await db.query<{ id: string }>(
        "select public.request_leave($1, $2, $3, $4, $5, 'Family') as id",
        [company.id, type, start, end, half],
      );
      return r.rows[0]!.id;
    });
  }

  async function balance(userId: string, employeeId: string, type: string, year = Y) {
    const r = await asUser({ userId }, (db) =>
      db.query<{
        balance: string;
        granted: string;
        carried: string;
        taken: string;
        pending: string;
      }>(
        "select balance, granted, carried, taken, pending from public.leave_balances($1, $2) where employee_id = $3 and leave_type_id = $4",
        [company.id, year, employeeId, type],
      ),
    );
    const row = r.rows[0];
    return row
      ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]))
      : undefined;
  }

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Leave Shop");
    await setPlan(company.id, "free");
    a = await addMember(company, owner.id, ["employee"]);
    b = await addMember(company, owner.id, ["employee"]);
    aId = await linkStaff(a, "Amaka", null);
    bId = await linkStaff(b, "Bisi", `${Y}-07-10`);
    const types = await asOwner((db) =>
      db.query<{ id: string; name: string }>(
        "select id, name from public.leave_types where company_id = $1 order by sort_order",
        [company.id],
      ),
    );
    expect(types.rows.map((t) => t.name)).toEqual(["Annual leave", "Sick leave", "Casual leave"]);
    annual = types.rows[0]!.id;
    sick = types.rows[1]!.id;
  });

  it("gives the year's days, and a share to someone starting mid-year", async () => {
    expect(await balance(a.id, aId, annual)).toMatchObject({ granted: 15, balance: 15 });
    // Starts in July: 6 of 12 months, 15 × 6/12 = 7.5.
    expect(await balance(b.id, bId, annual)).toMatchObject({ granted: 7.5 });
    // Nothing for a year before they started.
    expect(await balance(b.id, bId, annual, Y - 1)).toBeUndefined();
    // Staff see only their own balances.
    const seen = await asUser({ userId: a.id }, (db) =>
      db.query("select distinct employee_id from public.leave_balances($1, $2)", [company.id, Y]),
    );
    expect(seen.rows).toEqual([{ employee_id: aId }]);
  });

  it("counts working days, holds pending days and refuses overlaps and overdrafts", async () => {
    // Mon 1 – Mon 8 June: 6 working days (weekend not counted).
    const id = await request(a.id, annual, `${Y}-06-01`, `${Y}-06-08`);
    const r = await asAdmin((db) =>
      db.query("select days, status from public.leave_requests where id = $1", [id]),
    );
    expect(r.rows[0]).toEqual({ days: "6.0", status: "pending" });
    expect(await balance(a.id, aId, annual)).toMatchObject({ balance: 15, pending: 6 });
    await expectDbError(request(a.id, sick, `${Y}-06-05`, `${Y}-06-05`), /leave_overlaps/);
    await expectDbError(request(a.id, annual, `${Y}-07-01`, `${Y}-07-31`), /leave_not_enough:9/);
    await expectDbError(request(a.id, annual, `${Y}-06-13`, `${Y}-06-14`), /leave_no_working_days/);
    await expectDbError(
      request(a.id, annual, `${Y}-12-31`, `${Y + 1}-01-02`),
      /leave_crosses_year/,
    );
  });

  it("lets the approver approve, takes the days, and gives them back on cancel", async () => {
    const id = await asAdmin(async (db) => {
      const r = await db.query<{ id: string }>(
        "select id from public.leave_requests where employee_id = $1 and status = 'pending'",
        [aId],
      );
      return r.rows[0]!.id;
    });
    await expectDbError(
      asUser({ userId: b.id }, (db) =>
        db.query("select public.decide_leave($1, true, null)", [id]),
      ),
      /leave_not_found/,
    );
    await asOwner((db) => db.query("select public.decide_leave($1, true, 'Enjoy')", [id]));
    expect(await balance(a.id, aId, annual)).toMatchObject({ balance: 9, taken: 6, pending: 0 });
    await expectDbError(
      asOwner((db) => db.query("select public.decide_leave($1, false, null)", [id])),
      /leave_already_decided/,
    );
    const note = await asAdmin((db) =>
      db.query("select count(*)::int as n from public.notifications where dedupe_key like $1", [
        `leave:${id}%`,
      ]),
    );
    expect(note.rows[0]!.n).toBeGreaterThanOrEqual(2);
    // Approved leave in the future can be cancelled by the staff member.
    await asUser({ userId: a.id }, (db) => db.query("select public.cancel_leave($1)", [id]));
    expect(await balance(a.id, aId, annual)).toMatchObject({ balance: 15 });
  });

  it("makes approved leave not an absence for attendance", async () => {
    await setPlan(company.id, "starter");
    const id = await request(a.id, sick, `${Y}-06-02`, `${Y}-06-02`);
    await asOwner((db) => db.query("select public.decide_leave($1, true, null)", [id]));
    const r = await asOwner((db) =>
      db.query<{ work_date: string; scheduled: boolean; source: string }>(
        "select work_date::text, scheduled, source from public.expected_days($1, $2, $3) where employee_id = $4",
        [company.id, `${Y}-06-01`, `${Y}-06-02`, aId],
      ),
    );
    expect(r.rows).toEqual([
      { work_date: `${Y}-06-01`, scheduled: true, source: "business" },
      { work_date: `${Y}-06-02`, scheduled: false, source: "leave" },
    ]);
  });

  it("carries unused days over up to the limit, once the year has ended", async () => {
    // A year that has already ended: Amaka had 15 annual days and used none; the limit is 5.
    const past = new Date().getUTCFullYear() - 1;
    await asAdmin((db) =>
      db.query(
        "insert into public.leave_ledger (company_id, employee_id, leave_type_id, year, kind, days) values ($1, $2, $3, $4, 'grant', 15)",
        [company.id, aId, annual, past - 1],
      ),
    );
    expect(await balance(a.id, aId, annual, past)).toMatchObject({
      granted: 15,
      carried: 5,
      balance: 20,
    });
    // The year 2099 hasn't ended, so nothing is carried into 2100 yet.
    expect(await balance(a.id, aId, annual, Y + 1)).toMatchObject({ granted: 15, carried: 0 });
  });

  it("lets managers record leave and adjust balances with a reason, not their own", async () => {
    await asOwner((db) =>
      db.query("select public.record_leave($1, $2, $3, $4, true, 'Phoned in sick')", [
        bId,
        sick,
        `${Y}-08-03`,
        `${Y}-08-03`,
      ]),
    );
    expect(await balance(b.id, bId, sick)).toMatchObject({ taken: 0.5 });
    await expectDbError(
      asOwner((db) =>
        db.query("select public.adjust_leave_balance($1, $2, $3, 2, ' ')", [bId, annual, Y]),
      ),
      /leave_note_required/,
    );
    await asOwner((db) =>
      db.query("select public.adjust_leave_balance($1, $2, $3, 2, 'Worked a public holiday')", [
        bId,
        annual,
        Y,
      ]),
    );
    expect(await balance(b.id, bId, annual)).toMatchObject({ balance: 9.5 });
    await expectDbError(
      asAdmin((db) => db.query("delete from public.leave_ledger where employee_id = $1", [bId])),
      /append-only|not allowed|cannot/i,
    );
    // No direct writes to requests.
    await expectDbError(
      asUser({ userId: b.id }, (db) =>
        db.query("update public.leave_requests set status = 'approved' where employee_id = $1", [
          bId,
        ]),
      ),
      /permission denied/,
    );
  });

  it("shows teammates who is off, without the reason, and nothing to other businesses", async () => {
    const cal = await asUser({ userId: b.id }, (db) =>
      db.query("select * from public.leave_calendar($1, $2, $3)", [
        company.id,
        `${Y}-06-01`,
        `${Y}-08-31`,
      ]),
    );
    expect(cal.rows.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(cal.rows[0]!)).not.toContain("reason");
    const other = await createUser();
    await createCompany(other.id, "Other Leave Co");
    const seen = await asUser({ userId: other.id }, (db) =>
      db.query("select 1 from public.leave_requests where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
  });
});
