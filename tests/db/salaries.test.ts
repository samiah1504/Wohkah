/**
 * Phase 5: salaries. Amounts are integer kobo and reconcile exactly; runs are
 * snapshots and locked runs never change; preparing and approving are separate
 * permissions; staff see only their own locked slips and payments.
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

const naira = (n: number) => Math.round(n * 100);

describe("salaries", () => {
  let owner: { id: string };
  let company: Company;
  let a: { id: string; memberId: string };
  let b: { id: string; memberId: string };
  let clerk: { id: string };
  let approver: { id: string };
  let aId: string;
  let bId: string;
  const items: Record<string, string> = {};

  async function linkStaff(member: { memberId: string }, first: string) {
    const id = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.employees (company_id, first_name, last_name) values ($1, $2, 'Pay') returning id",
        [company.id, first],
      );
      return r.rows[0]!.id;
    });
    await asAdmin((db) =>
      db.query("update public.employees set member_id = $1 where id = $2", [member.memberId, id]),
    );
    return id;
  }

  const setSalary = (userId: string, employeeId: string, from: string, lines: [string, number][]) =>
    asUser({ userId }, (db) =>
      db.query("select public.set_staff_salary($1, $2, $3, 'Agreed pay')", [
        employeeId,
        from,
        JSON.stringify(
          lines.map(([item, amount]) => ({ item_id: items[item], amount_kobo: naira(amount) })),
        ),
      ]),
    );

  async function createRun(userId: string, period: string, branch: string | null = null) {
    return asUser({ userId }, async (db) => {
      const r = await db.query<{ id: string }>(
        "select public.create_salary_run($1, $2, $3) as id",
        [company.id, period, branch],
      );
      return r.rows[0]!.id;
    });
  }

  const approve = (userId: string, run: string) =>
    asUser({ userId }, async (db) => {
      const r = await db.query<{ s: string }>("select public.approve_salary_run($1) as s", [run]);
      return r.rows[0]!.s;
    });

  async function lines(run: string, employeeId: string) {
    const r = await asAdmin((db) =>
      db.query<{ label: string; kind: string; amount_kobo: string; source: string }>(
        "select label, kind, amount_kobo, source from public.salary_run_lines where run_id = $1 and employee_id = $2 order by sort_order, id",
        [run, employeeId],
      ),
    );
    return r.rows.map((l) => ({ ...l, amount_kobo: Number(l.amount_kobo) }));
  }

  async function staffRow(run: string, employeeId: string) {
    const r = await asAdmin((db) =>
      db.query<{ gross_kobo: string; deductions_kobo: string; net_kobo: string }>(
        "select gross_kobo, deductions_kobo, net_kobo from public.salary_run_staff where run_id = $1 and employee_id = $2",
        [run, employeeId],
      ),
    );
    const row = r.rows[0];
    return (
      row && {
        gross: Number(row.gross_kobo),
        deductions: Number(row.deductions_kobo),
        net: Number(row.net_kobo),
      }
    );
  }

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Salary Shop");
    // Members with access count against the plan's admin allowance: add them first.
    await setPlan(company.id, "growth");
    a = await addMember(company, owner.id, ["employee"]);
    b = await addMember(company, owner.id, ["employee"]);
    clerk = await addMember(company, owner.id, ["salary_clerk"]);
    approver = await addMember(company, owner.id, ["salary_approver"]);
    aId = await linkStaff(a, "Amaka");
    bId = await linkStaff(b, "Bisi");
    await setPlan(company.id, "free");
    const r = await asUser({ userId: owner.id }, (db) =>
      db.query<{ id: string; name: string }>(
        "select id, name from public.salary_items where company_id = $1",
        [company.id],
      ),
    );
    for (const row of r.rows) items[row.name] = row.id;
    expect(Object.keys(items).sort()).toEqual(
      [
        "Basic salary",
        "Housing allowance",
        "NHF",
        "PAYE tax",
        "Pension (staff share)",
        "Transport allowance",
      ].sort(),
    );
  });

  it("sets a salary from pay items, only with salary access", async () => {
    await setSalary(clerk.id, aId, "2025-06-15", [
      ["Basic salary", 150_000],
      ["Housing allowance", 50_000],
      ["PAYE tax", 12_345.67],
    ]);
    const r = await asAdmin((db) =>
      db.query("select effective_from::text from public.staff_salaries where employee_id = $1", [
        aId,
      ]),
    );
    expect(r.rows).toEqual([{ effective_from: "2025-06-01" }]);
    await expectDbError(
      setSalary(b.id, aId, "2025-06-01", [["Basic salary", 1]]),
      /salary_not_found/,
    );
    await expectDbError(
      setSalary(owner.id, aId, "2025-06-01", [["PAYE tax", 100]]),
      /salary_needs_earning/,
    );
    // Staff can't read salaries directly.
    const seen = await asUser({ userId: a.id }, (db) =>
      db.query("select 1 from public.staff_salaries"),
    );
    expect(seen.rowCount).toBe(0);
  });

  it("prepares the month's salaries to the kobo, leaving out staff without a salary", async () => {
    const run = await createRun(clerk.id, "2025-06-01");
    expect(await lines(run, aId)).toEqual([
      { label: "Basic salary", kind: "earning", amount_kobo: 15_000_000, source: "salary" },
      { label: "Housing allowance", kind: "earning", amount_kobo: 5_000_000, source: "salary" },
      { label: "PAYE tax", kind: "deduction", amount_kobo: 1_234_567, source: "salary" },
    ]);
    expect(await staffRow(run, aId)).toEqual({
      gross: 20_000_000,
      deductions: 1_234_567,
      net: 18_765_433,
    });
    expect(await staffRow(run, bId)).toBeUndefined();
    const totals = await asAdmin((db) =>
      db.query("select staff_count, net_kobo::int from public.salary_runs where id = $1", [run]),
    );
    expect(totals.rows[0]).toEqual({ staff_count: 1, net_kobo: 18_765_433 });
    await expectDbError(createRun(owner.id, "2025-06-01"), /salary_run_exists/);
    // One-off changes need Starter.
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "select public.add_salary_adjustment($1, '2025-06-01', 'earning', 'Bonus', 100, null)",
          [aId],
        ),
      ),
      /feature_not_in_plan:full_salaries/,
    );
  });

  it("is approved by someone with approval access, then can't change", async () => {
    const run = await asAdmin(async (db) => {
      const r = await db.query<{ id: string }>(
        "select id from public.salary_runs where company_id = $1 and period = '2025-06-01'",
        [company.id],
      );
      return r.rows[0]!.id;
    });
    await expectDbError(approve(clerk.id, run), /salary_not_found/);
    expect(await approve(approver.id, run)).toBe("locked");
    await expectDbError(
      asUser({ userId: clerk.id }, (db) =>
        db.query("select public.recalculate_salary_run($1)", [run]),
      ),
      /salary_run_not_draft|salary_run_locked/,
    );
    await expectDbError(
      asUser({ userId: clerk.id }, (db) => db.query("select public.delete_salary_run($1)", [run])),
      /salary_run_locked/,
    );
    await expectDbError(
      asAdmin((db) =>
        db.query("update public.salary_run_lines set amount_kobo = 1 where run_id = $1", [run]),
      ),
      /salary_run_locked/,
    );
    // A later pay rise doesn't change the locked month.
    await setSalary(owner.id, aId, "2025-06-01", [["Basic salary", 999_999]]);
    expect(await staffRow(run, aId)).toEqual({
      gross: 20_000_000,
      deductions: 1_234_567,
      net: 18_765_433,
    });
    await setSalary(owner.id, aId, "2025-06-01", [
      ["Basic salary", 150_000],
      ["Housing allowance", 50_000],
      ["PAYE tax", 12_345.67],
    ]);
  });

  it("records payments the business made, once, and tells the staff member", async () => {
    const run = await asAdmin(async (db) => {
      const r = await db.query<{ id: string }>(
        "select id from public.salary_runs where company_id = $1 and period = '2025-06-01'",
        [company.id],
      );
      return r.rows[0]!.id;
    });
    const pay = () =>
      asUser({ userId: clerk.id }, (db) =>
        db.query(
          "select public.record_salary_payment($1, $2, '2025-06-28', 'bank_transfer', 'TRF-1') as id",
          [run, aId],
        ),
      );
    await pay();
    await expectDbError(pay(), /salary_already_paid/);
    const mine = await asUser({ userId: a.id }, (db) =>
      db.query("select amount_kobo::int, method from public.salary_payments"),
    );
    expect(mine.rows).toEqual([{ amount_kobo: 18_765_433, method: "bank_transfer" }]);
    const note = await asAdmin((db) =>
      db.query("select body from public.notifications where user_id = $1 and kind = 'salary'", [
        a.id,
      ]),
    );
    expect(note.rows[0]!.body).toBe(
      "Your business recorded your June 2025 salary of ₦187,654.33 as paid on 28 Jun 2025.",
    );
    // No salary slips on Free.
    const slip = await asUser({ userId: a.id }, (db) =>
      db.query("select 1 from public.salary_run_lines"),
    );
    expect(slip.rowCount).toBe(0);
    await setPlan(company.id, "starter");
    const slip2 = await asUser({ userId: a.id }, (db) =>
      db.query("select 1 from public.salary_run_lines"),
    );
    expect(slip2.rowCount).toBe(3);
    const others = await asUser({ userId: b.id }, (db) =>
      db.query("select 1 from public.salary_run_lines"),
    );
    expect(others.rowCount).toBe(0);
  });

  it("applies one-off bonuses and repays advances month by month (Starter)", async () => {
    await asUser({ userId: clerk.id }, async (db) => {
      await db.query(
        "select public.add_salary_adjustment($1, '2025-07-01', 'earning', 'Sales bonus', $2, 'Best month')",
        [aId, naira(10_000)],
      );
      await db.query(
        "select public.add_salary_advance($1, $2, $3, '2025-07-01', '2025-06-20', 'School fees')",
        [aId, naira(100_000), naira(40_000)],
      );
    });
    const expected = [40_000, 40_000, 20_000];
    for (const [i, period] of ["2025-07-01", "2025-08-01", "2025-09-01"].entries()) {
      const run = await createRun(clerk.id, period);
      const l = await lines(run, aId);
      expect(l.find((x) => x.source === "advance")?.amount_kobo).toBe(naira(expected[i]!));
      expect(Boolean(l.find((x) => x.label === "Sales bonus"))).toBe(i === 0);
      await approve(owner.id, run);
    }
    const adv = await asUser({ userId: a.id }, (db) =>
      db.query("select status, repaid_kobo::int from public.salary_advances_for($1)", [company.id]),
    );
    expect(adv.rows).toEqual([{ status: "repaid", repaid_kobo: naira(100_000) }]);
    // The bonus belongs to the locked July run now.
    await expectDbError(
      asUser({ userId: clerk.id }, async (db) => {
        const r = await db.query<{ id: string }>(
          "select id from public.salary_adjustments where employee_id = $1",
          [aId],
        );
        await db.query("select public.remove_salary_adjustment($1)", [r.rows[0]!.id]);
      }),
      /salary_month_locked/,
    );
  });

  it("needs a second approver when set, deducts unpaid leave and late arrivals (Growth)", async () => {
    await setPlan(company.id, "growth");
    await asUser({ userId: owner.id }, (db) =>
      db.query(
        "insert into public.salary_settings (company_id, require_second_approval, lateness_deduction_kobo) values ($1, true, $2)",
        [company.id, naira(500)],
      ),
    );
    const unpaid = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.leave_types (company_id, name, days_per_year, paid) values ($1, 'Unpaid leave', null, false) returning id",
        [company.id],
      );
      return r.rows[0]!.id;
    });
    // Two unpaid working days (Tue 7 and Wed 8 October 2025) and one late arrival.
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.record_leave($1, $2, '2025-10-07', '2025-10-08', false, 'Family')", [
        aId,
        unpaid,
      ]),
    );
    await asAdmin((db) =>
      db.query(
        `insert into public.attendance_records (company_id, employee_id, work_date, clock_in_at, clock_out_at, status, source)
         values ($1, $2, '2025-10-13', '2025-10-13 13:00+01', '2025-10-13 17:00+01', 'closed', 'manual')`,
        [company.id, aId],
      ),
    );
    const days = await asAdmin(async (db) => {
      const r = await db.query<{ n: number }>(
        "select count(*)::int as n from generate_series('2025-10-01'::date, '2025-10-31', '1 day') d cross join lateral app.expected_day($1, d::date) x where x.scheduled",
        [aId],
      );
      return r.rows[0]!.n;
    });
    const run = await createRun(clerk.id, "2025-10-01");
    const l = await lines(run, aId);
    expect(l.find((x) => x.source === "unpaid_leave")?.amount_kobo).toBe(
      Math.round((20_000_000 / days) * 2),
    );
    expect(l.find((x) => x.source === "lateness")?.amount_kobo).toBe(naira(500));

    expect(await approve(owner.id, run)).toBe("awaiting_second_approval");
    await expectDbError(approve(owner.id, run), /salary_second_approver/);
    expect(await approve(approver.id, run)).toBe("locked");

    // A month runs for the whole business or by branch, not both.
    const branch = await asAdmin(async (db) => {
      const r = await db.query<{ id: string }>(
        "select id from public.branches where company_id = $1 limit 1",
        [company.id],
      );
      return r.rows[0]?.id ?? null;
    });
    if (branch) await expectDbError(createRun(owner.id, "2025-10-01", branch), /salary_run_exists/);
  });

  it("keeps salaries away from other businesses", async () => {
    const other = await createUser();
    await createCompany(other.id, "Other Pay Co");
    for (const table of ["salary_runs", "salary_run_lines", "salary_payments", "staff_salaries"]) {
      const r = await asUser({ userId: other.id }, (db) =>
        db.query(`select 1 from public.${table} where company_id = $1`, [company.id]),
      );
      expect(r.rowCount, table).toBe(0);
    }
    await expectDbError(
      asUser({ userId: other.id }, (db) =>
        db.query("select public.create_salary_run($1, '2025-11-01', null)", [company.id]),
      ),
      /salary_not_found/,
    );
  });
});
