import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";
import type { FormAssignmentStatus, FormFieldType } from "@/lib/copy/forms";
import type { Answer, SnapshotField } from "../schemas";

const UUID = /^[0-9a-f-]{36}$/;

function fail(what: string, error: { code?: string }): never {
  console.error(`[forms] ${what} failed`, { code: error.code });
  throw new Error(`Could not load ${what}.`);
}

export async function listForms(ctx: TenantContext, includeArchived = false) {
  const supabase = await createClient();
  let q = supabase
    .from("forms")
    .select(
      "id, name, description, is_private, starter_key, archived_at, updated_at, form_fields(count)",
    )
    .eq("company_id", ctx.company.id)
    .order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) fail("forms", error);
  return data.map(({ form_fields, ...f }) => ({
    ...f,
    fieldCount: (form_fields as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export type FormFieldRow = {
  id: string;
  position: number;
  label: string;
  help: string | null;
  type: FormFieldType;
  required: boolean;
  options: string[];
  maps_to: string | null;
};

export async function getForm(ctx: TenantContext, id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forms")
    .select(
      "id, name, description, is_private, starter_key, archived_at, form_fields(id, position, label, help, type, required, options, maps_to)",
    )
    .eq("company_id", ctx.company.id)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("form", error);
  if (!data) return null;
  const { form_fields, ...f } = data;
  return {
    ...f,
    fields: (form_fields as unknown as FormFieldRow[]).sort((a, b) => a.position - b.position),
  };
}

export type AssignmentRow = {
  id: string;
  form_name: string;
  status: FormAssignmentStatus;
  due_date: string | null;
  note: string | null;
  created_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  is_private: boolean;
  setup_item_id: string | null;
  employee: { id: string; full_name: string; job_title: string | null };
};

/** Forms sent to staff the viewer can see (RLS limits to their branches). */
export async function listAssignments(
  ctx: TenantContext,
  filter: "review" | "waiting" | "done",
): Promise<AssignmentRow[]> {
  const supabase = await createClient();
  const statuses: FormAssignmentStatus[] =
    filter === "review"
      ? ["submitted"]
      : filter === "waiting"
        ? ["pending", "returned"]
        : ["approved", "cancelled"];
  const { data, error } = await supabase
    .from("form_assignments")
    .select(
      "id, form_name, status, due_date, note, created_at, submitted_at, reviewed_at, is_private, setup_item_id, employee:employees(id, full_name, job_title)",
    )
    .eq("company_id", ctx.company.id)
    .in("status", statuses)
    .order(filter === "done" ? "reviewed_at" : "created_at", { ascending: filter !== "done" })
    .limit(300);
  if (error) fail("sent forms", error);
  return data as unknown as AssignmentRow[];
}

export async function staffAssignments(
  ctx: TenantContext,
  employeeId: string,
): Promise<AssignmentRow[]> {
  if (!UUID.test(employeeId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("form_assignments")
    .select(
      "id, form_name, status, due_date, note, created_at, submitted_at, reviewed_at, is_private, setup_item_id, employee:employees(id, full_name, job_title)",
    )
    .eq("company_id", ctx.company.id)
    .eq("employee_id", employeeId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });
  if (error) fail("forms", error);
  return data as unknown as AssignmentRow[];
}

/** One assignment with its fields and, if the viewer may see them, the answers. */
type Response = { answers: Record<string, Answer>; updated_at: string };

export async function getAssignment(ctx: TenantContext, id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("form_assignments")
    .select(
      "id, form_name, status, due_date, note, created_at, submitted_at, reviewed_at, is_private, setup_item_id, employee:employees(id, full_name, job_title), fields, form_responses(answers, updated_at)",
    )
    .eq("company_id", ctx.company.id)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("form", error);
  if (!data) return null;
  const { form_responses, fields, ...a } = data as unknown as AssignmentRow & {
    fields: SnapshotField[];
    form_responses: Response | Response[] | null;
  };
  // PostgREST returns a list here (the link is a composite key), possibly empty.
  const response = Array.isArray(form_responses) ? form_responses[0] : form_responses;
  return {
    ...a,
    fields,
    // null when RLS hides the answers from this viewer.
    answers: response ? response.answers : null,
  };
}

/** Staff who can be sent a form. */
export async function staffForForms(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, job_title, status")
    .eq("company_id", ctx.company.id)
    .in("status", ["invited", "onboarding", "active", "on_leave"])
    .order("full_name");
  if (error) fail("staff", error);
  return data;
}
