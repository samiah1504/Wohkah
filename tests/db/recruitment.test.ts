/**
 * Phase 3: recruitment. Plan gating, the public application link (service
 * role only), stages and their history, interviewers' limited access,
 * feedback, hiring into a staff record and deleting an applicant.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asAdmin,
  asAnon,
  asService,
  asUser,
  createCompany,
  createUser,
  expectDbError,
  pool,
  setPlan,
  type Company,
} from "./helpers";

afterAll(() => pool.end());

function apply(token: string, email: string, first = "Chidi") {
  return asService((db) =>
    db.query<{ id: string }>(
      "select public.submit_application($1, $2, 'Okafor', $3, '+2348031234567', 'I would like the job.', null, null) as id",
      [token, first, email],
    ),
  );
}

describe("recruitment", () => {
  let owner: { id: string };
  let company: Company;
  let interviewer: { id: string; memberId: string };
  let bystander: { id: string; memberId: string };
  let openingId: string;
  let token: string;

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Hiring Ltd");
    await setPlan(company.id, "growth");
    interviewer = await addMember(company, owner.id, ["employee"]);
    bystander = await addMember(company, owner.id, ["employee"]);
    const r = await asUser({ userId: owner.id }, (db) =>
      db.query<{ id: string; public_token: string }>(
        `insert into public.job_openings (company_id, title, description, status)
         values ($1, 'Shop assistant', 'Serve customers.', 'open') returning id, public_token`,
        [company.id],
      ),
    );
    openingId = r.rows[0]!.id;
    token = r.rows[0]!.public_token;
  });

  it("needs the Growth plan", async () => {
    const o = await createUser();
    const starter = await createCompany(o.id, "Starter Shop");
    await setPlan(starter.id, "starter");
    await expectDbError(
      asUser({ userId: o.id }, (db) =>
        db.query("insert into public.job_openings (company_id, title) values ($1, 'Driver')", [
          starter.id,
        ]),
      ),
      /row-level security/,
    );
  });

  it("takes applications through the server only, once per email address", async () => {
    await expectDbError(
      asAnon((db) => db.query("select * from public.public_job_opening($1)", [token])),
      /permission denied/,
    );
    await expectDbError(
      asUser({ userId: bystander.id }, (db) =>
        db.query(
          "select public.submit_application($1, 'A', 'B', 'a@example.com', null, null, null, null)",
          [token],
        ),
      ),
      /permission denied/,
    );
    const seen = await asService((db) =>
      db.query("select title, company_name from public.public_job_opening($1)", [token]),
    );
    expect(seen.rows[0]).toMatchObject({ title: "Shop assistant", company_name: "Hiring Ltd" });

    const a = await apply(token, "chidi@example.com");
    expect(a.rows[0]!.id).toBeTruthy();
    await expectDbError(apply(token, "Chidi@Example.com"), /already_applied/);
    await expectDbError(apply("not-a-token", "x@example.com"), /opening_closed/);

    const note = await asAdmin((db) =>
      db.query(
        "select title, link from public.notifications where user_id = $1 and kind = 'recruitment'",
        [owner.id],
      ),
    );
    expect(note.rows[0]!.title).toBe("New applicant: Shop assistant");
    expect(note.rows[0]!.link).toContain(`/w/${company.slug}/hiring/applicants/`);

    const events = await asUser({ userId: owner.id }, (db) =>
      db.query("select event from public.applicant_events where applicant_id = $1", [
        a.rows[0]!.id,
      ]),
    );
    expect(events.rows.map((e) => e.event)).toEqual(["applied"]);
  });

  it("stops taking applications once the opening is closed", async () => {
    const r = await asUser({ userId: owner.id }, (db) =>
      db.query<{ id: string; public_token: string }>(
        "insert into public.job_openings (company_id, title, status, closing_date) values ($1, 'Cashier', 'open', current_date - 1) returning id, public_token",
        [company.id],
      ),
    );
    await expectDbError(apply(r.rows[0]!.public_token, "late@example.com"), /opening_closed/);
  });

  it("lets recruiters add applicants by hand and records stage changes", async () => {
    await expectDbError(
      asUser({ userId: bystander.id }, (db) =>
        db.query(
          "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, 'X', 'Y', 'manual')",
          [company.id, openingId],
        ),
      ),
      /row-level security/,
    );
    // A manual entry can't pretend to come through the link.
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, 'X', 'Y', 'link')",
          [company.id, openingId],
        ),
      ),
      /row-level security|check constraint/,
    );
    const id = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, 'Bisi', 'Ade', 'manual') returning id",
        [company.id, openingId],
      );
      await db.query("update public.applicants set stage = 'screening', rating = 4 where id = $1", [
        r.rows[0]!.id,
      ]);
      return r.rows[0]!.id;
    });
    // Hiring only goes through hire_applicant().
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("update public.applicants set stage = 'hired' where id = $1", [id]),
      ),
      /Use Hire/,
    );
    const events = await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select event, details from public.applicant_events where applicant_id = $1 order by id",
        [id],
      ),
    );
    expect(events.rows.map((e) => e.event)).toEqual(["added", "stage_changed", "rated"]);
  });

  it("lets an interviewer see only their applicant and leave feedback", async () => {
    const [mine, other] = await asUser({ userId: owner.id }, async (db) => {
      const ids: string[] = [];
      for (const n of ["Tolu", "Emeka"]) {
        const r = await db.query<{ id: string }>(
          "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, $3, 'Test', 'manual') returning id",
          [company.id, openingId, n],
        );
        ids.push(r.rows[0]!.id);
      }
      return ids as [string, string];
    });
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.schedule_interview($1, now() + interval '1 day', 30, 'Shop', $2)", [
          mine,
          [crypto.randomUUID()],
        ]),
      ),
      /interviewer_not_found/,
    );
    const interviewId = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{ id: string }>(
        "select public.schedule_interview($1, now() + interval '1 day', 30, 'Shop', $2) as id",
        [mine, [interviewer.memberId]],
      );
      return r.rows[0]!.id;
    });
    const stage = await asAdmin((db) =>
      db.query("select stage from public.applicants where id = $1", [mine]),
    );
    expect(stage.rows[0]!.stage).toBe("interview");

    const visible = await asUser({ userId: interviewer.id }, (db) =>
      db.query("select id from public.applicants where company_id = $1", [company.id]),
    );
    expect(visible.rows.map((r) => r.id)).toEqual([mine]);
    expect(other).toBeTruthy();
    const none = await asUser({ userId: bystander.id }, (db) =>
      db.query("select id from public.applicants where company_id = $1", [company.id]),
    );
    expect(none.rowCount).toBe(0);

    // Interviewers can't move applicants along.
    const moved = await asUser({ userId: interviewer.id }, (db) =>
      db.query("update public.applicants set stage = 'offer' where id = $1", [mine]),
    );
    expect(moved.rowCount).toBe(0);

    await asUser({ userId: interviewer.id }, (db) =>
      db.query("select public.record_interview_feedback($1, 'yes', 4, 'Good with customers')", [
        interviewId,
      ]),
    );
    // A second submission replaces the first.
    await asUser({ userId: interviewer.id }, (db) =>
      db.query("select public.record_interview_feedback($1, 'strong_yes', 5, 'Very good')", [
        interviewId,
      ]),
    );
    await expectDbError(
      asUser({ userId: bystander.id }, (db) =>
        db.query("select public.record_interview_feedback($1, 'no', 1, null)", [interviewId]),
      ),
      /access to this applicant/,
    );
    const fb = await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select recommendation, rating from public.interview_feedback where interview_id = $1",
        [interviewId],
      ),
    );
    expect(fb.rows).toEqual([{ recommendation: "strong_yes", rating: 5 }]);
    const mineNotes = await asUser({ userId: bystander.id }, (db) =>
      db.query("select 1 from public.interview_feedback where interview_id = $1", [interviewId]),
    );
    expect(mineNotes.rowCount).toBe(0);

    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.cancel_interview($1)", [interviewId]),
    );
    const after = await asUser({ userId: interviewer.id }, (db) =>
      db.query("select id from public.applicants where company_id = $1", [company.id]),
    );
    expect(after.rowCount).toBe(0);
  });

  it("hires an applicant into a staff record, once", async () => {
    const a = await apply(token, "hire.me@example.com", "Ngozi");
    const id = a.rows[0]!.id;
    await expectDbError(
      asUser({ userId: interviewer.id }, (db) =>
        db.query("select public.hire_applicant($1, current_date, null)", [id]),
      ),
      /access to this applicant/,
    );
    const emp = await asUser({ userId: owner.id }, (db) =>
      db.query<{ id: string }>("select public.hire_applicant($1, current_date + 7, null) as id", [
        id,
      ]),
    );
    const staff = await asAdmin((db) =>
      db.query(
        "select full_name, email, phone, job_title, status, start_date = current_date + 7 as starts from public.employees where id = $1",
        [emp.rows[0]!.id],
      ),
    );
    expect(staff.rows[0]).toMatchObject({
      full_name: "Ngozi Okafor",
      email: "hire.me@example.com",
      phone: "+2348031234567",
      job_title: "Shop assistant",
      status: "onboarding",
      starts: true,
    });
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.hire_applicant($1, current_date, null)", [id]),
      ),
      /applicant_already_hired/,
    );
    // A hired applicant's record stays (it's linked to the staff record).
    const del = await asUser({ userId: owner.id }, (db) =>
      db.query("delete from public.applicants where id = $1", [id]),
    );
    expect(del.rowCount).toBe(0);
  });

  it("deletes an applicant and their history on request", async () => {
    const a = await apply(token, "remove.me@example.com", "Femi");
    const id = a.rows[0]!.id;
    await asUser({ userId: owner.id }, async (db) => {
      await db.query(
        "insert into public.applicant_events (company_id, applicant_id, event, details) values ($1, $2, 'note', $3)",
        [company.id, id, JSON.stringify({ text: "Called back" })],
      );
      const del = await db.query("delete from public.applicants where id = $1", [id]);
      expect(del.rowCount).toBe(1);
    });
    const left = await asAdmin((db) =>
      db.query("select 1 from public.applicant_events where applicant_id = $1", [id]),
    );
    expect(left.rowCount).toBe(0);
    // Only notes can be written by hand.
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "insert into public.applicant_events (company_id, applicant_id, event) values ($1, (select id from public.applicants where opening_id = $2 limit 1), 'hired')",
          [company.id, openingId],
        ),
      ),
      /row-level security/,
    );
  });

  it("keeps businesses apart", async () => {
    const o = await createUser();
    const other = await createCompany(o.id, "Other Growth Co");
    await setPlan(other.id, "growth");
    const seen = await asUser({ userId: o.id }, (db) =>
      db.query("select 1 from public.applicants where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
    await expectDbError(
      asUser({ userId: o.id }, (db) =>
        db.query(
          "insert into public.applicants (company_id, opening_id, first_name, last_name, source) values ($1, $2, 'X', 'Y', 'manual')",
          [company.id, openingId],
        ),
      ),
      /row-level security/,
    );
  });
});
