import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";

function fail(what: string, error: { message?: string }): never {
  console.error(`[leave] failed to load ${what}`, { message: error.message });
  throw new Error(`Couldn't load ${what}.`);
}

export type LeaveType = {
  id: string;
  name: string;
  days_per_year: number | null;
  carry_over_max: number;
  paid: boolean;
  sort_order: number;
  archived_at: string | null;
};

export async function leaveTypes(ctx: TenantContext, opts: { includeArchived?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("leave_types")
    .select("id, name, days_per_year, carry_over_max, paid, sort_order, archived_at")
    .eq("company_id", ctx.company.id)
    .order("sort_order")
    .order("name");
  if (!opts.includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) fail("leave types", error);
  return data.map((t) => ({
    ...t,
    days_per_year: t.days_per_year === null ? null : Number(t.days_per_year),
    carry_over_max: Number(t.carry_over_max),
  })) as LeaveType[];
}

export type Balance = {
  employee_id: string;
  leave_type_id: string;
  granted: number;
  carried: number;
  taken: number;
  adjusted: number;
  balance: number;
  pending: number;
};

export async function leaveBalances(ctx: TenantContext, year: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leave_balances", {
    p_company: ctx.company.id,
    p_year: year,
  });
  if (error) fail("leave balances", error);
  return (data ?? []).map((b) =>
    Object.fromEntries(
      Object.entries(b).map(([k, v]) => [
        k,
        typeof v === "string" && k.endsWith("_id") ? v : Number(v),
      ]),
    ),
  ) as unknown as Balance[];
}

export type LeaveRequest = {
  id: string;
  employee_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  half_day: boolean;
  days: number;
  reason: string | null;
  status: string;
  decision_note: string | null;
  created_at: string;
};

export async function leaveRequests(
  ctx: TenantContext,
  opts: { employeeId?: string; status?: string[]; from?: string; limit?: number } = {},
) {
  const supabase = await createClient();
  let q = supabase
    .from("leave_requests")
    .select(
      "id, employee_id, leave_type_id, start_date, end_date, half_day, days, reason, status, decision_note, created_at",
    )
    .eq("company_id", ctx.company.id)
    .order("start_date", { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.employeeId) q = q.eq("employee_id", opts.employeeId);
  if (opts.status) q = q.in("status", opts.status);
  if (opts.from) q = q.gte("end_date", opts.from);
  const { data, error } = await q;
  if (error) fail("leave requests", error);
  return data.map((r) => ({ ...r, days: Number(r.days) })) as LeaveRequest[];
}

export type OffEntry = {
  request_id: string;
  employee_id: string;
  full_name: string;
  start_date: string;
  end_date: string;
  half_day: boolean;
  status: string;
};

/** Who is off between two dates (people the signed-in person may see). */
export async function leaveCalendar(ctx: TenantContext, from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leave_calendar", {
    p_company: ctx.company.id,
    p_from: from,
    p_to: to,
  });
  if (error) fail("who is off", error);
  return (data ?? []) as OffEntry[];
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

export async function staffList(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, member_id, branch_id, status")
    .eq("company_id", ctx.company.id)
    .in("status", ["active", "onboarding", "on_leave"])
    .order("full_name");
  if (error) fail("staff", error);
  return data;
}
