import { NextResponse } from "next/server";
import { csvCell } from "@/lib/csv";
import { getTenant } from "@/lib/tenancy";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { todayIn } from "@/lib/dates";
import { FLAG_LABELS, RECORD_STATUS } from "@/lib/copy/attendance";
import { workedMs } from "@/modules/attendance/lib";
import { locationNames, recordsBetween, staffNames } from "@/modules/attendance/server/queries";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * CSV of attendance between two dates (at most 93 days), for the staff this
 * person may see (RLS). Starter plan and above. No coordinates are exported.
 */
export async function GET(request: Request, ctx: RouteContext<"/w/[slug]/attendance/export">) {
  const { slug } = await ctx.params;
  const tenant = await getTenant(slug);
  if (!tenant || !can(tenant, "attendance.view") || !hasFeature(tenant, "full_attendance")) {
    return new NextResponse("Not found", { status: 404 });
  }
  const sp = new URL(request.url).searchParams;
  const today = todayIn(tenant.company.timezone);
  const to = DATE.test(sp.get("to") ?? "") ? sp.get("to")! : today;
  const from = DATE.test(sp.get("from") ?? "") ? sp.get("from")! : `${to.slice(0, 7)}-01`;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (!(days >= 0 && days <= 92)) {
    return new NextResponse("Choose up to three months.", { status: 400 });
  }
  const [records, staff, locations] = await Promise.all([
    recordsBetween(tenant, from, to),
    staffNames(tenant),
    locationNames(tenant),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.full_name]));
  const tz = tenant.company.timezone;
  const time = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: tz,
        })
      : "";

  const header = [
    "Date",
    "Staff member",
    "Clock in",
    "Clock out",
    "Expected start",
    "Expected end",
    "Break (minutes)",
    "Worked (minutes)",
    "Late (minutes)",
    "Left early (minutes)",
    "Overtime (minutes)",
    "Work location",
    "Status",
    "How recorded",
    "Flags",
    "Note",
  ];
  const lines = [
    header,
    ...records.map((r) => {
      const worked = r.clock_out_at ? workedMs(r) : null;
      return [
        r.work_date,
        names.get(r.employee_id) ?? "",
        time(r.clock_in_at),
        time(r.clock_out_at),
        time(r.expected_start),
        time(r.expected_end),
        String(r.break_minutes ?? 0),
        worked === null ? "" : String(Math.round(worked / 60_000)),
        r.late_minutes ? String(r.late_minutes) : "",
        r.early_minutes ? String(r.early_minutes) : "",
        r.overtime_minutes ? String(r.overtime_minutes) : "",
        (r.in_location_id && locations.names.get(r.in_location_id)) || "",
        RECORD_STATUS[r.status]?.label ?? r.status,
        r.source === "clock"
          ? "Clocked on phone"
          : r.source === "manual"
            ? "Recorded by hand"
            : "Corrected",
        r.flags.map((f) => FLAG_LABELS[f] ?? f).join("; "),
        r.note ?? "",
      ];
    }),
  ].map((cols) => cols.map(csvCell).join(","));

  return new NextResponse("\ufeff" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="attendance-${tenant.company.slug}-${from}-to-${to}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
