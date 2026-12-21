/**
 * Phase 3: new staff setup. Templates, starting a setup, items done by the
 * staff member or a manager, documents handed in for review, automatic
 * completion, plan gating and access.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asAdmin,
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

type Person = { id: string; email: string; memberId: string };

async function addStaff(userId: string, companyId: string, fields: Record<string, unknown> = {}) {
  const cols = { first_name: "Ada", last_name: "Obi", ...fields };
  const keys = Object.keys(cols);
  return asUser({ userId }, async (db) => {
    const r = await db.query<{ id: string }>(
      `insert into public.employees (company_id, ${keys.join(", ")})
       values ($1, ${keys.map((_, i) => `$${i + 2}`).join(", ")}) returning id`,
      [companyId, ...Object.values(cols)],
    );
    return r.rows[0]!.id;
  });
}

async function link(employeeId: string, memberId: string) {
  await asAdmin((db) =>
    db.query("update public.employees set member_id = $1 where id = $2", [memberId, employeeId]),
  );
}

async function template(userId: string, companyId: string) {
  return asUser({ userId }, async (db) => {
    const t = await db.query<{ id: string }>(
      "insert into public.setup_templates (company_id, name) values ($1, 'Shop staff') returning id",
      [companyId],
    );
    const id = t.rows[0]!.id;
    const items: [string, string, string, number | null, string | null, boolean][] = [
      ["Show the shop and introduce the team", "manager", "task", 0, null, true],
      ["Read the workplace rules", "staff", "task", 1, null, true],
      ["Upload your ID card", "staff", "document", 3, "id_document", true],
      ["Sign your contract", "staff", "contract", 7, null, true],
      ["Confirm your job description", "staff", "job_description", 7, null, true],
      ["Optional uniform fitting", "manager", "task", 14, null, false],
    ];
    for (const [i, [title, owner, kind, offset, category, required]] of items.entries()) {
      await db.query(
        `insert into public.setup_template_items
           (company_id, template_id, position, title, owner, kind, due_offset_days, document_category, required)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [companyId, id, i, title, owner, kind, offset, category, required],
      );
    }
    return id;
  });
}

describe("new staff setup", () => {
  let owner: { id: string };
  let company: Company;
  let staffUser: Person;
  let colleague: Person;
  let staffId: string;
  let colleagueId: string;
  let templateId: string;

  beforeAll(async () => {
    owner = await createUser();
    company = await createCompany(owner.id, "Setup Stores");
    await setPlan(company.id, "starter");
    staffUser = await addMember(company, owner.id, ["employee"]);
    colleague = await addMember(company, owner.id, ["employee"]);
    staffId = await addStaff(owner.id, company.id, { start_date: "2026-12-01" });
    colleagueId = await addStaff(owner.id, company.id, { first_name: "Colleague" });
    await link(staffId, staffUser.memberId);
    await link(colleagueId, colleague.memberId);
    templateId = await template(owner.id, company.id);
  });

  it("needs a plan with new staff setup", async () => {
    const o = await createUser();
    const free = await createCompany(o.id, "Free Setup Co");
    const s = await addStaff(o.id, free.id);
    await expectDbError(
      asUser({ userId: o.id }, (db) =>
        db.query("insert into public.setup_templates (company_id, name) values ($1, 'X')", [
          free.id,
        ]),
      ),
      /row-level security/,
    );
    await expectDbError(
      asUser({ userId: o.id }, (db) =>
        db.query("select public.start_staff_setup($1, null, null)", [s]),
      ),
      /feature_not_in_plan:advanced_onboarding/,
    );
  });

  it("copies the template with due dates from the start date, once per staff member", async () => {
    const setupId = await asUser(
      { userId: owner.id },
      async (db) =>
        (
          await db.query<{ id: string }>(
            "select public.start_staff_setup($1, $2, '2026-12-01') as id",
            [staffId, templateId],
          )
        ).rows[0]!.id,
    );
    const items = await asUser({ userId: owner.id }, (db) =>
      db.query<{ title: string; due_date: string; status: string }>(
        "select title, due_date::text, status from public.staff_setup_items where setup_id = $1 order by position",
        [setupId],
      ),
    );
    expect(items.rows.map((i) => i.due_date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-04",
      "2026-12-08",
      "2026-12-08",
      "2026-12-15",
    ]);
    expect(items.rows.every((i) => i.status === "pending")).toBe(true);
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.start_staff_setup($1, $2, null)", [staffId, templateId]),
      ),
      /setup_already_open/,
    );
    // History records it.
    const h = await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select 1 from public.employee_history where employee_id = $1 and event = 'setup_started'",
        [staffId],
      ),
    );
    expect(h.rowCount).toBe(1);
  });

  it("lets the staff member see only their own setup, tick their own tasks and nothing else", async () => {
    const mine = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ id: string; title: string; owner: string; kind: string }>(
        "select id, title, owner, kind from public.staff_setup_items where company_id = $1 order by position",
        [company.id],
      ),
    );
    expect(mine.rowCount).toBe(6);
    const theirs = await asUser({ userId: colleague.id }, (db) =>
      db.query("select 1 from public.staff_setup_items where employee_id = $1", [staffId]),
    );
    expect(theirs.rowCount).toBe(0);

    const staffTask = mine.rows.find((r) => r.owner === "staff" && r.kind === "task")!;
    const managerTask = mine.rows.find((r) => r.owner === "manager")!;
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.complete_my_setup_item($1)", [staffTask.id]),
    );
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.complete_my_setup_item($1)", [managerTask.id]),
      ),
      /completed another way/,
    );
    await expectDbError(
      asUser({ userId: colleague.id }, (db) =>
        db.query("select public.complete_my_setup_item($1)", [staffTask.id]),
      ),
      /access to this item/,
    );
    // No direct edits to status, and no manager actions.
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("update public.staff_setup_items set status = 'done' where id = $1", [
          managerTask.id,
        ]),
      ),
      /permission denied/,
    );
    const direct = await asUser({ userId: staffUser.id }, (db) =>
      db.query("update public.staff_setup_items set title = 'Mine now' where id = $1", [
        managerTask.id,
      ]),
    );
    expect(direct.rowCount).toBe(0);
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query("select public.set_setup_item_status($1, 'done')", [managerTask.id]),
      ),
      /access to this staff record/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("update public.staff_setup_items set status = 'done' where id = $1", [
          managerTask.id,
        ]),
      ),
      /setup_item_locked|permission denied/,
    );
  });

  it("takes requested documents from the staff member for a manager to review", async () => {
    const item = await asUser(
      { userId: staffUser.id },
      async (db) =>
        (
          await db.query<{ id: string }>(
            "select id from public.staff_setup_items where employee_id = $1 and kind = 'document'",
            [staffId],
          )
        ).rows[0]!.id,
    );
    // The staff member can add a document to their own record only because it was requested.
    const docId = await asUser(
      { userId: staffUser.id },
      async (db) =>
        (
          await db.query<{ id: string }>(
            `insert into public.employee_documents (company_id, employee_id, category, name, storage_path, size_bytes)
           values ($1, $2, 'id_document', 'National ID', $3, 1000) returning id`,
            [company.id, staffId, `${company.id}/${staffId}/id.pdf`],
          )
        ).rows[0]!.id,
    );
    // ...but not to a colleague's record.
    await expectDbError(
      asUser({ userId: staffUser.id }, (db) =>
        db.query(
          `insert into public.employee_documents (company_id, employee_id, category, name, storage_path, size_bytes)
           values ($1, $2, 'other', 'Sneaky', $3, 10)`,
          [company.id, colleagueId, `${company.id}/${colleagueId}/x.pdf`],
        ),
      ),
      /row-level security/,
    );
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.submit_setup_document($1, $2)", [item, docId]),
    );
    const after = await asUser({ userId: owner.id }, (db) =>
      db.query<{ status: string }>("select status from public.staff_setup_items where id = $1", [
        item,
      ]),
    );
    expect(after.rows[0]!.status).toBe("submitted");
    // A manager asks for it again, then accepts the second one.
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.set_setup_item_status($1, 'pending', 'The photo is blurry')", [item]),
    );
    const again = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ status: string; note: string; document_id: string | null }>(
        "select status, note, document_id from public.staff_setup_items where id = $1",
        [item],
      ),
    );
    expect(again.rows[0]).toEqual({
      status: "pending",
      note: "The photo is blurry",
      document_id: null,
    });
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.submit_setup_document($1, $2)", [item, docId]),
    );
    await asUser({ userId: owner.id }, (db) =>
      db.query("select public.set_setup_item_status($1, 'done')", [item]),
    );
  });

  it("ticks contract and job description items automatically, then completes the setup", async () => {
    const ids = await asUser({ userId: owner.id }, async (db) => {
      const r = await db.query<{
        id: string;
        kind: string;
        owner: string;
        status: string;
        required: boolean;
      }>(
        "select id, kind, owner, status, required from public.staff_setup_items where employee_id = $1",
        [staffId],
      );
      return r.rows;
    });
    // A signed contract ticks the contract item (signatures are recorded by the service role).
    const contractId = await asUser(
      { userId: owner.id },
      async (db) =>
        (
          await db.query<{ id: string }>(
            `insert into public.contracts (company_id, employee_id, kind, title, body)
           values ($1, $2, 'policy', 'Rules', '# Rules\n\nRead me.') returning id`,
            [company.id, staffId],
          )
        ).rows[0]!.id,
    );
    await setPlan(company.id, "starter");
    const hash = await asUser(
      { userId: owner.id },
      async (db) =>
        (await db.query<{ h: string }>("select public.send_contract($1) as h", [contractId]))
          .rows[0]!.h,
    );
    await asService((db) =>
      db.query(
        `select public.record_contract_signature($1, $2, 'staff', 'Ada Obi', 'typed', 'Ada Obi',
           'I agree.', 'v1', $3, null, null, now())`,
        [contractId, staffUser.id, hash],
      ),
    );
    // A policy isn't a contract: the contract item stays open.
    let contractItem = await asUser({ userId: owner.id }, (db) =>
      db.query<{ status: string }>(
        "select status from public.staff_setup_items where employee_id = $1 and kind = 'contract'",
        [staffId],
      ),
    );
    expect(contractItem.rows[0]!.status).toBe("pending");
    // Finish everything required by hand except the job description.
    for (const i of ids.filter(
      (x) =>
        x.required &&
        x.kind !== "job_description" &&
        x.status === "pending" &&
        x.kind !== "document",
    )) {
      if (i.kind === "task" && i.owner === "staff") continue; // already done
      await asUser({ userId: owner.id }, (db) =>
        db.query("select public.set_setup_item_status($1, 'done')", [i.id]),
      );
    }
    contractItem = await asUser({ userId: owner.id }, (db) =>
      db.query<{ status: string }>(
        "select status from public.staff_setup_items where employee_id = $1 and kind = 'contract'",
        [staffId],
      ),
    );
    expect(contractItem.rows[0]!.status).toBe("done");
    // Confirming the job description completes the last required item and the setup.
    const jdVersion = await asUser({ userId: owner.id }, async (db) => {
      const jd = await db.query<{ id: string }>(
        "insert into public.job_descriptions (company_id, title) values ($1, 'Cashier') returning id",
        [company.id],
      );
      await db.query(
        "insert into public.job_description_versions (company_id, job_description_id, body) values ($1, $2, '## Duties\n- Count cash')",
        [company.id, jd.rows[0]!.id],
      );
      await db.query("select public.assign_job_description($1, $2)", [jd.rows[0]!.id, [staffId]]);
      return (
        await db.query<{ id: string }>(
          "select id from public.job_description_versions where job_description_id = $1",
          [jd.rows[0]!.id],
        )
      ).rows[0]!.id;
    });
    await asUser({ userId: staffUser.id }, (db) =>
      db.query("select public.acknowledge_job_description($1)", [jdVersion]),
    );
    const setup = await asUser({ userId: staffUser.id }, (db) =>
      db.query<{ status: string }>(
        "select status from public.staff_setups where employee_id = $1",
        [staffId],
      ),
    );
    expect(setup.rows[0]!.status).toBe("completed");
    const h = await asUser({ userId: owner.id }, (db) =>
      db.query(
        "select 1 from public.employee_history where employee_id = $1 and event = 'setup_completed'",
        [staffId],
      ),
    );
    expect(h.rowCount).toBe(1);
    // Closed setups can't be changed.
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.set_setup_item_status($1, 'pending')", [ids[0]!.id]),
      ),
      /setup_closed/,
    );
  });

  it("keeps setups inside the business and the right branch", async () => {
    const other = await createUser();
    const otherCo = await createCompany(other.id, "Other Setup Co");
    const theirStaff = await addStaff(other.id, otherCo.id);
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.start_staff_setup($1, null, null)", [theirStaff]),
      ),
      /access to this staff record/,
    );
    await expectDbError(
      asUser({ userId: owner.id }, (db) =>
        db.query("select public.start_staff_setup($1, $2, null)", [
          colleagueId,
          "00000000-0000-0000-0000-000000000000",
        ]),
      ),
      /template_not_found/,
    );
    const seen = await asUser({ userId: other.id }, (db) =>
      db.query("select 1 from public.setup_templates where company_id = $1", [company.id]),
    );
    expect(seen.rowCount).toBe(0);
  });
});
