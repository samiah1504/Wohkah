/**
 * Phase 3: forms. Building a form, sending it, the staff member's answers
 * (checked against the fields they were sent), review, copying linked
 * answers into the staff record, privacy of answers, and forms as a step in
 * a new staff setup.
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

async function addStaff(userId: string, companyId: string, first = "Ada") {
  return asUser({ userId }, async (db) => {
    const r = await db.query<{ id: string }>(
      "insert into public.employees (company_id, first_name, last_name) values ($1, $2, 'Obi') returning id",
      [companyId, first],
    );
    return r.rows[0]!.id;
  });
}

async function giveRole(company: Company, memberId: string, permissions: string[]) {
  await asAdmin(async (db) => {
    const role = await db.query<{ id: string }>(
      "insert into public.roles (company_id, name) values ($1, $2) returning id",
      [company.id, `Role ${Math.random().toString(36).slice(2, 8)}`],
    );
    for (const p of permissions) {
      await db.query(
        "insert into public.role_permissions (company_id, role_id, permission_key) values ($1, $2, $3)",
        [company.id, role.rows[0]!.id, p],
      );
    }
    await db.query(
      "insert into public.member_roles (company_id, member_id, role_id, scope_type) values ($1, $2, $3, 'company')",
      [company.id, memberId, role.rows[0]!.id],
    );
  });
}

type FieldDef = {
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
  maps_to?: string;
};

async function makeForm(
  userId: string,
  companyId: string,
  name: string,
  fields: FieldDef[],
  isPrivate = true,
) {
  return asUser({ userId }, async (db) => {
    const f = await db.query<{ id: string }>(
      "insert into public.forms (company_id, name, is_private) values ($1, $2, $3) returning id",
      [companyId, name, isPrivate],
    );
    const ids: Record<string, string> = {};
    for (const [i, d] of fields.entries()) {
      const r = await db.query<{ id: string }>(
        `insert into public.form_fields (company_id, form_id, position, label, type, required, options, maps_to)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [
          companyId,
          f.rows[0]!.id,
          i,
          d.label,
          d.type,
          d.required ?? false,
          JSON.stringify(d.options ?? []),
          d.maps_to ?? null,
        ],
      );
      ids[d.label] = r.rows[0]!.id;
    }
    return { id: f.rows[0]!.id, fields: ids };
  });
}

async function assignmentFor(userId: string, employeeId: string, formName: string) {
  return asUser(
    { userId },
    async (db) =>
      (
        await db.query<{ id: string; status: string }>(
          "select id, status from public.form_assignments where employee_id = $1 and form_name = $2 order by created_at desc limit 1",
          [employeeId, formName],
        )
      ).rows[0]!,
  );
}

describe("forms", () => {
  let owner: { id: string };
  let company: Company;
  let staffUser: { id: string; memberId: string };
  let colleague: { id: string; memberId: string };
  let lineManager: { id: string; memberId: string };
  let staffId: string;
  let colleagueId: string;
  let details: Awaited<ReturnType<typeof makeForm>>;
  let uniform: Awaited<ReturnType<typeof makeForm>>;

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Forms Ltd");
    await setPlan(company.id, "starter");
    staffUser = await addMember(company, owner.id, ["employee"]);
    colleague = await addMember(company, owner.id, ["employee"]);
    lineManager = await addMember(company, owner.id, ["employee"]);
    await giveRole(company, lineManager.memberId, ["staff.view", "staff.manage"]);
    staffId = await addStaff(owner.id, company.id);
    colleagueId = await addStaff(owner.id, company.id, "Colleague");
    await asAdmin(async (db) => {
      await db.query("update public.employees set member_id = $1 where id = $2", [
        staffUser.memberId,
        staffId,
      ]);
      await db.query("update public.employees set member_id = $1 where id = $2", [
        colleague.memberId,
        colleagueId,
      ]);
    });
    details = await makeForm(owner.id, company.id, "Staff details", [
      { label: "Phone number", type: "phone", required: true, maps_to: "phone" },
      { label: "Date of birth", type: "date", required: true, maps_to: "date_of_birth" },
      {
        label: "Gender",
        type: "single_choice",
        options: ["Female", "Male", "Other", "Prefer not to say"],
        maps_to: "gender",
      },
      { label: "Home address", type: "short_text", maps_to: "address_line1" },
      { label: "Account number", type: "short_text", maps_to: "bank_account_number" },
      { label: "Anything else?", type: "long_text" },
    ]);
    uniform = await makeForm(
      owner.id,
      company.id,
      "Uniform",
      [
        {
          label: "Shirt size",
          type: "single_choice",
          required: true,
          options: ["S", "M", "L", "XL"],
        },
        { label: "Needs safety boots", type: "yes_no" },
        { label: "Extras", type: "multi_choice", options: ["Cap", "Apron", "Badge"] },
      ],
      false,
    );
  });

  it("needs a plan with new staff setup, and checks linked fields", async () => {
    const o = await createUser();
    const free = await createCompany(o.id, "Free Forms Co");
    await expectDbError(
      asUser({ userId: o.id }, (db) =>
        db.query("insert into public.forms (company_id, name) values ($1, 'X')", [free.id]),
      ),
      /row-level security/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "insert into public.form_fields (company_id, form_id, label, type, maps_to) values ($1, $2, 'DOB', 'short_text', 'date_of_birth')",
          [company.id, uniform.id],
        ),
      ),
      /check constraint/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query(
          "insert into public.form_fields (company_id, form_id, label, type, maps_to) values ($1, $2, 'Salary', 'number', 'salary')",
          [company.id, uniform.id],
        ),
      ),
      /check constraint/,
    );
    // Staff can't see forms being built.
    const seen = await asUser({ userId: staffUser.id }, (db) =>
      db.query("select 1 from public.forms where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
  });

  it("sends forms, and the staff member answers only their own", async () => {
    const n = await asUser(
      { userId: owner.id },
      async (db) =>
        (
          await db.query<{ n: number }>("select public.assign_form($1, $2, '2026-12-31') as n", [
            details.id,
            [staffId, colleagueId],
          ])
        ).rows[0]!.n,
    );
    expect(n).toBe(2);
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.assign_form($1, $2)", [uniform.id, [staffId]]),
    );
    // A staff member sees their own assignments only.
    const mine = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ employee_id: string }>(
        "select employee_id from public.form_assignments where company_id = $1",
        [company.id],
      ),
    );
    expect(mine.rows.every((r) => r.employee_id === staffId)).toBe(true);
    expect(mine.rowCount).toBe(2);

    const a = await assignmentFor(staffUser.id, staffId, "Staff details");
    const f = details.fields;
    // Required answers and formats are checked.
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.submit_form_response($1, $2)", [
          a.id,
          { [f["Phone number"]!]: "0803 123 4567" },
        ]),
      ),
      /form_answer_required:Date of birth/,
    );
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.submit_form_response($1, $2)", [
          a.id,
          { [f["Phone number"]!]: "0803 123 4567", [f["Date of birth"]!]: "1995-02-31" },
        ]),
      ),
      /form_answer_invalid:Date of birth/,
    );
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.submit_form_response($1, $2)", [
          a.id,
          {
            [f["Phone number"]!]: "0803 123 4567",
            [f["Date of birth"]!]: "1995-02-11",
            [f["Gender"]!]: "Robot",
          },
        ]),
      ),
      /form_answer_invalid:Gender/,
    );
    // A colleague can't answer someone else's form.
    await expectDbError(
      asUser({ userId: colleague.id }, (db) =>
        db.query("select public.submit_form_response($1, $2)", [a.id, {}]),
      ),
      /access to this form/,
    );
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.submit_form_response($1, $2)", [
        a.id,
        {
          [f["Phone number"]!]: "0803 123 4567",
          [f["Date of birth"]!]: "1995-02-11",
          [f["Gender"]!]: "Prefer not to say",
          [f["Home address"]!]: "12 Allen Avenue, Ikeja",
          [f["Account number"]!]: "0123 456 789",
          "not-a-field": "ignored",
        },
      ]),
    );
    const stored = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ answers: Record<string, unknown> }>(
        "select answers from public.form_responses where assignment_id = $1",
        [a.id],
      ),
    );
    expect(stored.rows[0]!.answers["not-a-field"]).toBeUndefined();
    // Submitted answers can't be changed until they're sent back.
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.submit_form_response($1, '{}')", [a.id]),
      ),
      /form_not_open/,
    );
  });

  it("keeps private answers from managers without access to private details", async () => {
    const a = await assignmentFor(owner.id, staffId, "Staff details");
    const u = await assignmentFor(owner.id, staffId, "Uniform");
    // The line manager sees that it was sent, but not the answers.
    const status = await asUser({ userId: lineManager.id }, (db) =>
      db.query<{ status: string; is_private: boolean }>(
        "select status, is_private from public.form_assignments where id = $1",
        [a.id],
      ),
    );
    expect(status.rows[0]).toEqual({ status: "submitted", is_private: true });
    const answers = await asUser({ userId: lineManager.id }, (db) =>
      db.query("select 1 from public.form_responses where assignment_id in ($1, $2)", [a.id, u.id]),
    );
    expect(answers.rowCount).toBe(1); // only the uniform form, which isn't private
    await expectDbError(
      asUser({ userId: lineManager.id }, (db) =>
        db.query("select public.review_form_response($1, true)", [a.id]),
      ),
      /access to this form/,
    );
    // No direct writes at all.
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("update public.form_responses set answers = '{}' where assignment_id = $1", [
          a.id,
        ]),
      ),
      /permission denied/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("update public.form_assignments set status = 'approved' where id = $1", [a.id]),
      ),
      /permission denied/,
    );
  });

  it("sends answers back with a note, then copies approved answers into the staff record", async () => {
    const a = await assignmentFor(owner.id, staffId, "Staff details");
    await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select public.review_form_response($1, false, 'Please check your date of birth.')",
        [a.id],
      ),
    );
    const back = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ status: string; note: string }>(
        "select status, note from public.form_assignments where id = $1",
        [a.id],
      ),
    );
    expect(back.rows[0]).toEqual({ status: "returned", note: "Please check your date of birth." });
    const f = details.fields;
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.submit_form_response($1, $2)", [
        a.id,
        {
          [f["Phone number"]!]: "0803 123 4567",
          [f["Date of birth"]!]: "1995-03-11",
          [f["Gender"]!]: "Prefer not to say",
          [f["Home address"]!]: "12 Allen Avenue, Ikeja",
          [f["Account number"]!]: "0123 456 789",
        },
      ]),
    );
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.review_form_response($1, true)", [a.id]),
    );
    const record = await asUser({ userId: owner.id }, (db) =>
      db.query<{
        phone: string;
        date_of_birth: string;
        gender: string;
        line1: string;
        acct: string;
      }>(
        `select e.phone, p.date_of_birth::text, p.gender, p.home_address->>'line1' as line1, p.bank_account_number as acct
         from public.employees e join public.employee_private p on p.employee_id = e.id where e.id = $1`,
        [staffId],
      ),
    );
    expect(record.rows[0]).toEqual({
      phone: "0803 123 4567",
      date_of_birth: "1995-03-11",
      gender: "prefer_not_to_say",
      line1: "12 Allen Avenue, Ikeja",
      acct: "0123456789",
    });
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.review_form_response($1, true)", [a.id]),
      ),
      /form_not_submitted/,
    );
  });

  it("lets a manager without private access review a form that isn't private", async () => {
    const u = await assignmentFor(staffUser.id, staffId, "Uniform");
    const fields = uniform.fields;
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.submit_form_response($1, $2)", [
          u.id,
          { [fields["Shirt size"]!]: "M", [fields["Extras"]!]: ["Cap", "Umbrella"] },
        ]),
      ),
      /form_answer_invalid:Extras/,
    );
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.submit_form_response($1, $2)", [
        u.id,
        {
          [fields["Shirt size"]!]: "M",
          [fields["Needs safety boots"]!]: true,
          [fields["Extras"]!]: ["Cap"],
        },
      ]),
    );
    await asUser({ userId: lineManager.id }, (db) =>
      db.query("select public.review_form_response($1, true)", [u.id]),
    );
    expect((await assignmentFor(owner.id, staffId, "Uniform")).status).toBe("approved");
  });

  it("makes a form a step in a new staff setup", async () => {
    const tpl = await asUser({ userId: owner.id }, async (db) => {
      const t = await db.query<{ id: string }>(
        "insert into public.setup_templates (company_id, name) values ($1, 'With a form') returning id",
        [company.id],
      );
      await db.query(
        `insert into public.setup_template_items (company_id, template_id, position, title, owner, kind, form_id, due_offset_days)
         values ($1, $2, 0, 'Fill in the uniform form', 'staff', 'form', $3, 2)`,
        [company.id, t.rows[0]!.id, uniform.id],
      );
      return t.rows[0]!.id;
    });
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.start_staff_setup($1, $2, '2027-01-04')", [colleagueId, tpl]),
    );
    const item = await asUser({ userId: colleague.id }, (db) =>
      db.query<{ id: string; status: string; form_assignment_id: string; due_date: string }>(
        "select id, status, form_assignment_id, due_date::text from public.staff_setup_items where employee_id = $1 and kind = 'form'",
        [colleagueId],
      ),
    );
    const row = item.rows[0]!;
    expect(row.form_assignment_id).toBeTruthy();
    expect(row.due_date).toBe("2027-01-06");
    // Answering it moves the setup item along; approving completes the setup.
    await asUser({ userId: colleague.id }, (db) =>
      db.query("select public.submit_form_response($1, $2)", [
        row.form_assignment_id,
        { [uniform.fields["Shirt size"]!]: "L" },
      ]),
    );
    const submitted = await asUser({ userId: owner.id }, (db) =>
      db.query<{ status: string }>("select status from public.staff_setup_items where id = $1", [
        row.id,
      ]),
    );
    expect(submitted.rows[0]!.status).toBe("submitted");
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.review_form_response($1, true)", [row.form_assignment_id]),
    );
    const setup = await asUser({ userId: colleague.id }, (db) =>
      db.query<{ status: string }>(
        "select status from public.staff_setups where employee_id = $1",
        [colleagueId],
      ),
    );
    expect(setup.rows[0]!.status).toBe("completed");
    // Form items can't be added to a setup by hand.
    await expectDbError(
      asUser({ userId: owner.id }, async (db) => {
        const s = await db.query<{ id: string }>(
          "select public.start_staff_setup($1, null, null) as id",
          [staffId],
        );
        return db.query(
          "insert into public.staff_setup_items (company_id, setup_id, title, owner, kind) values ($1, $2, 'X', 'staff', 'form')",
          [company.id, s.rows[0]!.id],
        );
      }),
      /staff_setup_items_form_check/,
    );
  });

  it("keeps forms inside the business", async () => {
    const other = await createUser();
    const otherCo = await createCompany(other.id, "Other Forms Co");
    await setPlan(otherCo.id, "starter");
    await expectDbError(
      asUser({ userId: other.id }, (db) =>
        db.query("select public.assign_form($1, $2)", [details.id, [staffId]]),
      ),
      /form_not_found/,
    );
    const theirStaff = await addStaff(other.id, otherCo.id);
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.assign_form($1, $2)", [uniform.id, [theirStaff]]),
      ),
      /access to this staff record/,
    );
    const seen = await asUser({ userId: other.id }, (db) =>
      db.query("select 1 from public.form_responses where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
  });
});
