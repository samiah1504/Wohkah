/**
 * Phase 3: reminders. One scheduled function writes in-app reminders for
 * setup items, forms, interviews and job openings, each exactly once.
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

describe("reminders", () => {
  let owner: { id: string };
  let company: Company;
  let staff: { id: string; memberId: string };
  let interviewer: { id: string; memberId: string };

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Reminder Shop");
    await setPlan(company.id, "growth");
    staff = await addMember(company, owner.id, ["employee"]);
    interviewer = await addMember(company, owner.id, ["employee"]);

    const employeeId = await asUser({ userId: owner.id }, async (db) => {
      const emp = await db.query<{ id: string }>(
        "insert into public.employees (company_id, first_name, last_name) values ($1, 'Amaka', 'Due') returning id",
        [company.id],
      );
      return emp.rows[0]!.id;
    });
    await asAdmin((a) =>
      a.query("update public.employees set member_id = $1 where id = $2", [
        staff.memberId,
        employeeId,
      ]),
    );
    await asUser({ userId: owner.id }, async (db) => {
      const setup = await db.query<{ id: string }>(
        "select public.start_staff_setup($1, null, null) as id",
        [employeeId],
      );
      await db.query(
        `insert into public.staff_setup_items (company_id, setup_id, title, owner, kind, due_date) values
           ($1, $2, 'Bring your ID', 'staff', 'task', current_date - 1),
           ($1, $2, 'Order a uniform', 'manager', 'task', current_date + 1),
           ($1, $2, 'Later task', 'staff', 'task', current_date + 10)`,
        [company.id, setup.rows[0]!.id],
      );
      const form = await db.query<{ id: string }>(
        "insert into public.forms (company_id, name, is_private) values ($1, 'Uniform', false) returning id",
        [company.id],
      );
      await db.query(
        "insert into public.form_fields (company_id, form_id, position, label, type) values ($1, $2, 0, 'Size', 'short_text')",
        [company.id, form.rows[0]!.id],
      );
      await db.query("select public.assign_form($1, $2, current_date + 1)", [
        form.rows[0]!.id,
        [employeeId],
      ]);

      const opening = await db.query<{ id: string }>(
        "insert into public.job_openings (company_id, title, status, closing_date) values ($1, 'Cashier', 'open', current_date + 1) returning id",
        [company.id],
      );
      const applicant = await db.query<{ id: string }>(
        "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, 'Tunde', 'Applicant', 'manual') returning id",
        [company.id, opening.rows[0]!.id],
      );
      await db.query(
        "select public.schedule_interview($1, (current_date + 1)::timestamp + interval '12 hours', 30, 'Shop', $2)",
        [applicant.rows[0]!.id, [interviewer.memberId]],
      );
    });
  });

  async function reminders(userId: string) {
    const r = await asAdmin((db) =>
      db.query<{ kind: string; title: string; link: string }>(
        "select kind, title, link from public.notifications where user_id = $1 and kind like '%reminder' order by title",
        [userId],
      ),
    );
    return r.rows;
  }

  it("reminds each person once about what is due", async () => {
    const run = () =>
      asAdmin((db) => db.query<{ n: number }>("select app.send_due_reminders() as n"));
    const first = await run();
    expect(first.rows[0]!.n).toBeGreaterThanOrEqual(5);
    const second = await run();
    expect(second.rows[0]!.n).toBe(0);

    const mine = await reminders(staff.id);
    expect(mine.map((r) => r.title)).toEqual(["Due tomorrow: Uniform", "Overdue: Bring your ID"]);
    expect(mine[1]!.link).toBe(`/w/${company.slug}/me?tab=setup`);

    const ownerTitles = (await reminders(owner.id)).map((r) => r.title);
    expect(ownerTitles).toEqual([
      "Applications close tomorrow: Cashier",
      "New staff setup: Amaka Due",
    ]);

    const theirs = await reminders(interviewer.id);
    expect(theirs.map((r) => r.title)).toEqual(["Interview tomorrow: Tunde Applicant"]);
  });

  it("can't be run by signed-in users", async () => {
    await expectDbError(
      asUser({ userId: owner.id }, (db) => db.query("select app.send_due_reminders()")),
      /permission denied/,
    );
  });
});
