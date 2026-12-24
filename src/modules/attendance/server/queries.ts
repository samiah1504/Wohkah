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
  "id, employee_id, work_date, clock_in_at, clock_out_at, in_location_id, out_location_id, status, source, flags, note, in_photo_path, out_photo_path";

export async function getAttendanceSettings(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_settings")
    .select("require_photo, max_accuracy_m")
    .eq("company_id", ctx.company.id)
    .maybeSingle();
  if (error) fail("attendance settings", error);
  return { requirePhoto: data?.require_photo ?? false, maxAccuracyM: data?.max_accuracy_m ?? 100 };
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
