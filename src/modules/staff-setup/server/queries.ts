import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";
import type { SetupItemKind, SetupItemOwner, SetupItemStatus, SetupStatus } from "@/lib/copy/setup";
import type { DocumentCategory } from "@/lib/copy/staff";

const UUID = /^[0-9a-f-]{36}$/;

function fail(what: string, error: { code?: string }): never {
  console.error(`[staff-setup] ${what} failed`, { code: error.code });
  throw new Error(`Could not load ${what}.`);
}

// ---------------------------------------------------------------------------
// Checklists (templates)
// ---------------------------------------------------------------------------
export async function listSetupTemplates(ctx: TenantContext, includeArchived = false) {
  const supabase = await createClient();
  let q = supabase
    .from("setup_templates")
    .select(
      "id, name, description, starter_key, archived_at, updated_at, setup_template_items(count)",
    )
    .eq("company_id", ctx.company.id)
    .order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) fail("setup checklists", error);
  return data.map(({ setup_template_items, ...t }) => ({
    ...t,
    itemCount: (setup_template_items as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export type SetupTemplateItem = {
  id: string;
  position: number;
  title: string;
  details: string | null;
  owner: SetupItemOwner;
  kind: SetupItemKind;
  due_offset_days: number | null;
  document_category: DocumentCategory | null;
  form_id: string | null;
  required: boolean;
};

export async function getSetupTemplate(ctx: TenantContext, id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("setup_templates")
    .select(
      "id, name, description, starter_key, archived_at, updated_at, setup_template_items(id, position, title, details, owner, kind, due_offset_days, document_category, form_id, required)",
    )
    .eq("company_id", ctx.company.id)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("setup checklist", error);
  if (!data) return null;
  const { setup_template_items, ...t } = data;
  return {
    ...t,
    items: (setup_template_items as SetupTemplateItem[]).sort((a, b) => a.position - b.position),
  };
}

// ---------------------------------------------------------------------------
// Setups
// ---------------------------------------------------------------------------
export type SetupItem = {
  id: string;
  position: number;
  title: string;
  details: string | null;
  owner: SetupItemOwner;
  kind: SetupItemKind;
  due_date: string | null;
  required: boolean;
  document_category: DocumentCategory | null;
  status: SetupItemStatus;
  document_id: string | null;
  form_assignment_id: string | null;
  submitted_at: string | null;
  done_at: string | null;
  note: string | null;
};

export type Setup = {
  id: string;
  employee_id: string;
  title: string;
  status: SetupStatus;
  start_date: string;
  created_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  items: SetupItem[];
};

const SETUP_COLUMNS =
  "id, employee_id, title, status, start_date, created_at, completed_at, cancelled_at, staff_setup_items(id, position, title, details, owner, kind, due_date, required, document_category, status, document_id, form_assignment_id, submitted_at, done_at, note)";

type RawSetup = Omit<Setup, "items"> & { staff_setup_items: SetupItem[] };
const shape = ({ staff_setup_items, ...s }: RawSetup): Setup => ({
  ...s,
  items: [...staff_setup_items].sort(
    (a, b) => a.position - b.position || a.title.localeCompare(b.title),
  ),
});

/** All setups for one staff member, newest first (the open one, if any, comes first). */
export async function staffSetups(ctx: TenantContext, employeeId: string): Promise<Setup[]> {
  if (!UUID.test(employeeId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_setups")
    .select(SETUP_COLUMNS)
    .eq("company_id", ctx.company.id)
    .eq("employee_id", employeeId)
    .order("created_at", { ascending: false });
  if (error) fail("setup", error);
  const rows = (data as unknown as RawSetup[]).map(shape);
  return rows.sort(
    (a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress"),
  );
}

export type SetupSummary = {
  id: string;
  title: string;
  status: SetupStatus;
  start_date: string;
  completed_at: string | null;
  employee: { id: string; full_name: string; job_title: string | null };
  total: number;
  done: number;
  waitingForReview: number;
  overdue: number;
};

/** Setups the viewer can see (RLS limits them to their branches), for the list page. */
export async function listSetups(
  ctx: TenantContext,
  filter: "open" | "completed" | "cancelled",
  today: string,
): Promise<SetupSummary[]> {
  const supabase = await createClient();
  const status = filter === "open" ? "in_progress" : filter;
  const { data, error } = await supabase
    .from("staff_setups")
    .select(
      "id, title, status, start_date, completed_at, employees(id, full_name, job_title), staff_setup_items(status, required, due_date)",
    )
    .eq("company_id", ctx.company.id)
    .eq("status", status)
    .order(filter === "open" ? "start_date" : "created_at", { ascending: filter === "open" })
    .limit(200);
  if (error) fail("setups", error);
  return data.map((s) => {
    const items = s.staff_setup_items as {
      status: SetupItemStatus;
      required: boolean;
      due_date: string | null;
    }[];
    const counted = items.filter((i) => i.required);
    return {
      id: s.id,
      title: s.title,
      status: s.status as SetupStatus,
      start_date: s.start_date,
      completed_at: s.completed_at,
      employee: s.employees as unknown as SetupSummary["employee"],
      total: counted.length,
      done: counted.filter((i) => i.status === "done" || i.status === "skipped").length,
      waitingForReview: items.filter((i) => i.status === "submitted").length,
      overdue: items.filter(
        (i) => i.status === "pending" && i.due_date !== null && i.due_date < today,
      ).length,
    };
  });
}

/** Active staff who don't have an open setup, for the "Start a setup" picker. */
export async function staffWithoutOpenSetup(ctx: TenantContext) {
  const supabase = await createClient();
  const [staff, open] = await Promise.all([
    supabase
      .from("employees")
      .select("id, full_name, job_title, start_date, status")
      .eq("company_id", ctx.company.id)
      .in("status", ["invited", "onboarding", "active"])
      .order("full_name"),
    supabase
      .from("staff_setups")
      .select("employee_id")
      .eq("company_id", ctx.company.id)
      .eq("status", "in_progress"),
  ]);
  if (staff.error) fail("staff", staff.error);
  if (open.error) fail("setups", open.error);
  const busy = new Set(open.data.map((o) => o.employee_id));
  return staff.data.filter((s) => !busy.has(s.id));
}
