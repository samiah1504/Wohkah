import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";
import type { PayItem } from "../lib";

export * from "../lib";

function fail(what: string, error: { message?: string }): never {
  console.error(`[salaries] failed to load ${what}`, { message: error.message });
  throw new Error(`Couldn't load ${what}.`);
}

export type SalaryItem = PayItem & {
  statutory: string | null;
  sort_order: number;
  archived_at: string | null;
};

export async function salaryItems(ctx: TenantContext, opts: { includeArchived?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("salary_items")
    .select("id, name, kind, statutory, sort_order, archived_at")
    .eq("company_id", ctx.company.id)
    .order("kind", { ascending: false })
    .order("sort_order")
    .order("name");
  if (!opts.includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) fail("pay items", error);
  return data as SalaryItem[];
}

export async function salarySettings(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("salary_settings")
    .select("pay_day, require_second_approval, deduct_unpaid_leave, lateness_deduction_kobo")
    .eq("company_id", ctx.company.id)
    .maybeSingle();
  if (error) fail("salary settings", error);
  return {
    payDay: data?.pay_day ?? null,
    requireSecondApproval: data?.require_second_approval ?? false,
    deductUnpaidLeave: data?.deduct_unpaid_leave ?? true,
    latenessDeductionKobo: Number(data?.lateness_deduction_kobo ?? 0),
  };
}

/** Each person's salary in force in a month: employee → { from, lines }. */
export async function salariesFor(ctx: TenantContext, period: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_salaries_for", {
    p_company: ctx.company.id,
    p_period: period,
  });
  if (error) fail("salaries", error);
  const out = new Map<
    string,
    { from: string; lines: { item_id: string; amount_kobo: number }[] }
  >();
  for (const r of data ?? []) {
    const cur = out.get(r.employee_id) ?? { from: r.effective_from, lines: [] };
    cur.lines.push({ item_id: r.item_id, amount_kobo: Number(r.amount_kobo) });
    out.set(r.employee_id, cur);
  }
  return out;
}

/** Salary versions for one person, newest first. */
export async function salaryHistory(employeeId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_salaries")
    .select("id, effective_from, note, created_at, staff_salary_lines(item_id, amount_kobo)")
    .eq("employee_id", employeeId)
    .order("effective_from", { ascending: false })
    .limit(24);
  if (error) fail("salary history", error);
  return data.map((s) => ({
    ...s,
    lines: s.staff_salary_lines.map((l) => ({
      item_id: l.item_id,
      amount_kobo: Number(l.amount_kobo),
    })),
  }));
}

export async function staffList(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, job_title, member_id, branch_id, status")
    .eq("company_id", ctx.company.id)
    .in("status", ["active", "onboarding", "on_leave"])
    .order("full_name");
  if (error) fail("staff", error);
  return data;
}

export async function branches(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id, name")
    .eq("company_id", ctx.company.id)
    .order("name");
  if (error) fail("branches", error);
  return data;
}

export type SalaryRun = {
  id: string;
  period: string;
  branch_id: string | null;
  status: string;
  staff_count: number;
  gross_kobo: number;
  deductions_kobo: number;
  net_kobo: number;
  calculated_at: string | null;
  first_approved_by: string | null;
  locked_at: string | null;
};

const RUN_COLUMNS =
  "id, period, branch_id, status, staff_count, gross_kobo, deductions_kobo, net_kobo, calculated_at, first_approved_by, locked_at";

const asRun = (r: Record<string, unknown>) =>
  ({
    ...r,
    gross_kobo: Number(r.gross_kobo),
    deductions_kobo: Number(r.deductions_kobo),
    net_kobo: Number(r.net_kobo),
  }) as SalaryRun;

export async function runsFor(
  ctx: TenantContext,
  opts: { period?: string; locked?: boolean; limit?: number } = {},
) {
  const supabase = await createClient();
  let q = supabase
    .from("salary_runs")
    .select(RUN_COLUMNS)
    .eq("company_id", ctx.company.id)
    .order("period", { ascending: false })
    .limit(opts.limit ?? 36);
  if (opts.period) q = q.eq("period", opts.period);
  if (opts.locked) q = q.eq("status", "locked");
  const { data, error } = await q;
  if (error) fail("salary runs", error);
  return data.map(asRun);
}

export async function runById(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("salary_runs")
    .select(RUN_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("salary run", error);
  return data ? asRun(data) : null;
}

export type RunStaff = {
  run_id: string;
  employee_id: string;
  full_name: string;
  job_title: string | null;
  branch_id: string | null;
  gross_kobo: number;
  deductions_kobo: number;
  net_kobo: number;
};

export async function runStaff(runIds: string[], employeeId?: string) {
  if (!runIds.length) return [];
  const supabase = await createClient();
  let q = supabase
    .from("salary_run_staff")
    .select(
      "run_id, employee_id, full_name, job_title, branch_id, gross_kobo, deductions_kobo, net_kobo",
    )
    .in("run_id", runIds)
    .order("full_name");
  if (employeeId) q = q.eq("employee_id", employeeId);
  const { data, error } = await q;
  if (error) fail("salary list", error);
  return data.map((s) => ({
    ...s,
    gross_kobo: Number(s.gross_kobo),
    deductions_kobo: Number(s.deductions_kobo),
    net_kobo: Number(s.net_kobo),
  })) as RunStaff[];
}

export type RunLine = {
  employee_id: string;
  kind: "earning" | "deduction";
  label: string;
  amount_kobo: number;
  source: string;
  statutory: string | null;
  explanation: string;
};

export async function runLines(runId: string, employeeId?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("salary_run_lines")
    .select("employee_id, kind, label, amount_kobo, source, statutory, explanation")
    .eq("run_id", runId)
    .order("sort_order")
    .order("id");
  if (employeeId) q = q.eq("employee_id", employeeId);
  const { data, error } = await q;
  if (error) fail("salary lines", error);
  return data.map((l) => ({ ...l, amount_kobo: Number(l.amount_kobo) })) as RunLine[];
}

export type Payment = {
  id: string;
  run_id: string;
  employee_id: string;
  amount_kobo: number;
  paid_on: string;
  method: string;
  reference: string | null;
  voided_at: string | null;
  void_reason: string | null;
};

export async function payments(
  ctx: TenantContext,
  opts: { runIds?: string[]; employeeId?: string; includeVoided?: boolean; limit?: number } = {},
) {
  const supabase = await createClient();
  let q = supabase
    .from("salary_payments")
    .select(
      "id, run_id, employee_id, amount_kobo, paid_on, method, reference, voided_at, void_reason",
    )
    .eq("company_id", ctx.company.id)
    .order("paid_on", { ascending: false })
    .order("recorded_at", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.runIds)
    q = q.in("run_id", opts.runIds.length ? opts.runIds : ["00000000-0000-0000-0000-000000000000"]);
  if (opts.employeeId) q = q.eq("employee_id", opts.employeeId);
  if (!opts.includeVoided) q = q.is("voided_at", null);
  const { data, error } = await q;
  if (error) fail("salary payments", error);
  return data.map((p) => ({ ...p, amount_kobo: Number(p.amount_kobo) })) as Payment[];
}

export async function adjustments(ctx: TenantContext, period: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("salary_adjustments")
    .select("id, employee_id, period, kind, label, amount_kobo, note, run_id")
    .eq("company_id", ctx.company.id)
    .eq("period", period)
    .order("created_at");
  if (error) fail("bonuses and deductions", error);
  return data.map((a) => ({ ...a, amount_kobo: Number(a.amount_kobo) }));
}

export async function advances(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("salary_advances_for", { p_company: ctx.company.id });
  if (error) fail("salary advances", error);
  return (data ?? []).map((a) => ({
    ...a,
    amount_kobo: Number(a.amount_kobo),
    monthly_kobo: Number(a.monthly_kobo),
    repaid_kobo: Number(a.repaid_kobo),
  }));
}

export async function myEmployeeId(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id")
    .eq("company_id", ctx.company.id)
    .eq("member_id", ctx.memberId)
    .maybeSingle();
  if (error) fail("your record", error);
  return data?.id ?? null;
}

export async function paymentList(runId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("salary_payment_list", { p_run: runId });
  if (error) return { error };
  return { rows: (data ?? []).map((r) => ({ ...r, net_kobo: Number(r.net_kobo) })) };
}
