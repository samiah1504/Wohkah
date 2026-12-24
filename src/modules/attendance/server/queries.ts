import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";
import { NOTICE_VERSION } from "@/lib/copy/attendance";
import type { AttendanceRecord } from "../lib";

export type { AttendanceRecord, MonthSummary } from "../lib";
export { monthRange, shiftMonth, summarise } from "../lib";

function fail(what: string, error: { message?: string }): never {
  console.error(`[attendance] failed to load ${what}`, { message: error.message });
  throw new Error(`Couldn't load ${what}.`);
}

const RECORD_COLUMNS =
  "id, employee_id, work_date, clock_in_at, clock_out_at, in_location_id, out_location_id, status, source, flags, note, in_photo_path, out_photo_path, late_minutes, early_minutes, overtime_minutes, break_minutes, expected_start, expected_end";

export async function getAttendanceSettings(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_settings")
    .select("require_photo, max_accuracy_m, late_grace_minutes")
    .eq("company_id", ctx.company.id)
    .maybeSingle();
  if (error) fail("attendance settings", error);
  return {
    requirePhoto: data?.require_photo ?? false,
    maxAccuracyM: data?.max_accuracy_m ?? 100,
    graceMinutes: data?.late_grace_minutes ?? 10,
  };
}

/** Names of the business's work locations, by id (archived included, for old records). */
export async function locationNames(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_locations")
    .select("id, name, latitude, archived_at")
    .eq("company_id", ctx.company.id);
  if (error) fail("work locations", error);
  return {
    names: new Map(data.map((w) => [w.id, w.name])),
    usable: data.filter((w) => !w.archived_at && w.latitude !== null).length,
  };
}

/** Everything the clock page needs for the signed-in staff member. */
export async function myClockState(ctx: TenantContext, employeeId: string, today: string) {
  const supabase = await createClient();
  const [notice, open, todays] = await Promise.all([
    supabase
      .from("attendance_notice_acceptances")
      .select("accepted_at")
      .eq("employee_id", employeeId)
      .eq("version", NOTICE_VERSION)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select(RECORD_COLUMNS)
      .eq("employee_id", employeeId)
      .eq("status", "open")
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select(RECORD_COLUMNS)
      .eq("employee_id", employeeId)
      .eq("work_date", today)
      .maybeSingle(),
  ]);
  if (notice.error) fail("location notice", notice.error);
  if (open.error) fail("attendance", open.error);
  if (todays.error) fail("attendance", todays.error);
  return {
    acceptedNotice: Boolean(notice.data),
    open: open.data as AttendanceRecord | null,
    today: todays.data as AttendanceRecord | null,
  };
}

/** Records of one staff member between two dates (inclusive), newest first. */
export async function recordsFor(
  ctx: TenantContext,
  employeeId: string,
  from: string,
  to: string,
): Promise<AttendanceRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .eq("company_id", ctx.company.id)
    .eq("employee_id", employeeId)
    .gte("work_date", from)
    .lte("work_date", to)
    .order("work_date", { ascending: false });
  if (error) fail("attendance", error);
  return data as AttendanceRecord[];
}

/** Staff the signed-in person may see, with their record for one day. */
export async function dayBoard(ctx: TenantContext, date: string) {
  const supabase = await createClient();
  const [staff, records] = await Promise.all([
    supabase
      .from("employees")
      .select("id, full_name, job_title, branch_id, status, member_id")
      .eq("company_id", ctx.company.id)
      .in("status", ["active", "onboarding", "on_leave"])
      .order("full_name"),
    supabase
      .from("attendance_records")
      .select(RECORD_COLUMNS)
      .eq("company_id", ctx.company.id)
      .eq("work_date", date),
  ]);
  if (staff.error) fail("staff", staff.error);
  if (records.error) fail("attendance", records.error);
  const byEmployee = new Map((records.data as AttendanceRecord[]).map((r) => [r.employee_id, r]));
  return staff.data.map((s) => ({ ...s, record: byEmployee.get(s.id) ?? null }));
}

export async function staffName(ctx: TenantContext, employeeId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, job_title, member_id")
    .eq("company_id", ctx.company.id)
    .eq("id", employeeId)
    .maybeSingle();
  if (error) fail("staff", error);
  return data;
}

/** Short-lived links to clock-in photos the signed-in person may see. */
export async function photoUrls(paths: string[]) {
  if (paths.length === 0) return new Map<string, string>();
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("attendance-photos")
    .createSignedUrls(paths, 300);
  if (error) {
    console.error("[attendance] photo links failed", { message: error.message });
    return new Map<string, string>();
  }
  return new Map(
    data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])),
  );
}

/** The signed-in person's own staff record in this business, if any. */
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

// ---------------------------------------------------------------------------
// Schedules (Starter)
// ---------------------------------------------------------------------------
export type ExpectedDay = {
  employee_id: string;
  work_date: string;
  scheduled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  source: string;
};

export async function expectedDays(ctx: TenantContext, from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("expected_days", {
    p_company: ctx.company.id,
    p_from: from,
    p_to: to,
  });
  if (error) fail("work schedules", error);
  return (data ?? []) as ExpectedDay[];
}

export type Shift = {
  id: string;
  employee_id: string;
  work_date: string;
  start_time: string | null;
  end_time: string | null;
  day_off: boolean;
  note: string | null;
};

export async function shiftsBetween(ctx: TenantContext, from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shifts")
    .select("id, employee_id, work_date, start_time, end_time, day_off, note")
    .eq("company_id", ctx.company.id)
    .gte("work_date", from)
    .lte("work_date", to)
    .order("work_date");
  if (error) fail("shifts", error);
  return data as Shift[];
}

export async function staffHours(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_work_hours")
    .select("employee_id, working_days, start_time, end_time")
    .eq("company_id", ctx.company.id);
  if (error) fail("working hours", error);
  return new Map(data.map((h) => [h.employee_id, h]));
}

export async function businessHours(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .select("working_days, work_start, work_end")
    .eq("id", ctx.company.id)
    .single();
  if (error) fail("business hours", error);
  return data;
}

export async function staffNames(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, member_id, status")
    .eq("company_id", ctx.company.id)
    .order("full_name");
  if (error) fail("staff", error);
  return data;
}

export type SwapRequest = {
  id: string;
  shift_id: string;
  requester_id: string;
  colleague_id: string;
  colleague_shift_id: string | null;
  reason: string | null;
  status: string;
  created_at: string;
};

export async function swapRequests(ctx: TenantContext, opts: { open?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("shift_swap_requests")
    .select(
      "id, shift_id, requester_id, colleague_id, colleague_shift_id, reason, status, created_at",
    )
    .eq("company_id", ctx.company.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (opts.open) q = q.in("status", ["with_colleague", "with_manager"]);
  const { data, error } = await q;
  if (error) fail("shift swaps", error);
  return data as SwapRequest[];
}

export async function swapColleagues(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("swap_colleagues", { p_company: ctx.company.id });
  if (error) fail("colleagues", error);
  return (data ?? []) as { id: string; full_name: string }[];
}

export type Correction = {
  id: string;
  employee_id: string;
  work_date: string;
  clock_in_at: string;
  clock_out_at: string | null;
  reason: string;
  status: string;
  decision_note: string | null;
  created_at: string;
};

export async function corrections(
  ctx: TenantContext,
  opts: { employeeId?: string; pending?: boolean } = {},
) {
  const supabase = await createClient();
  let q = supabase
    .from("attendance_corrections")
    .select(
      "id, employee_id, work_date, clock_in_at, clock_out_at, reason, status, decision_note, created_at",
    )
    .eq("company_id", ctx.company.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (opts.employeeId) q = q.eq("employee_id", opts.employeeId);
  if (opts.pending) q = q.eq("status", "pending");
  const { data, error } = await q;
  if (error) fail("corrections", error);
  return data as Correction[];
}

export async function openBreak(recordId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_breaks")
    .select("started_at")
    .eq("record_id", recordId)
    .is("ended_at", null)
    .maybeSingle();
  if (error) fail("breaks", error);
  return data?.started_at ?? null;
}

/** Records between two dates for everyone the signed-in person may see (for downloads and reports). */
export async function recordsBetween(ctx: TenantContext, from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_records")
    .select(RECORD_COLUMNS)
    .eq("company_id", ctx.company.id)
    .gte("work_date", from)
    .lte("work_date", to)
    .order("work_date")
    .limit(10_000);
  if (error) fail("attendance", error);
  return data as AttendanceRecord[];
}
