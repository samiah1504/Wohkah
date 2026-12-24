import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { Alert, Card, CardContent } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate, todayIn } from "@/lib/dates";
import { durationLabel } from "@/lib/copy/attendance";
import { listBranches } from "@/modules/workspace/server/queries";
import { dayBoard, expectedDays, recordsBetween } from "@/modules/attendance/server/queries";
import { addDays, buildReport, latenessByWeek } from "@/modules/attendance/lib";

export const metadata: Metadata = { title: "Attendance reports" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 62;

export default function AttendanceReportsPage(props: PageProps<"/w/[slug]/attendance/reports">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const header = (
          <PageHeader
            title="Attendance reports"
            description="Days worked, absences, late arrivals and overtime for each person, across any dates and branches."
          />
        );
        if (!hasFeature(ctx, "advanced_attendance_reports")) {
          return (
            <>
              {header}
              <UpgradePrompt
                prompt={featurePrompt(slug, ctx.plan.code, "advanced_attendance_reports")}
                canManage={can(ctx, "subscription.manage")}
              />
            </>
          );
        }
        const sp = await props.searchParams;
        const today = todayIn(ctx.company.timezone);
        let to = typeof sp.to === "string" && DATE.test(sp.to) && sp.to <= today ? sp.to : today;
        let from =
          typeof sp.from === "string" && DATE.test(sp.from) ? sp.from : `${to.slice(0, 7)}-01`;
        let note: string | null = null;
        if (from > to) [from, to] = [to, from];
        if (from < addDays(to, -(MAX_DAYS - 1))) {
          from = addDays(to, -(MAX_DAYS - 1));
          note = `Reports cover up to ${MAX_DAYS} days, so this one starts on ${formatDate(from)}.`;
        }
        const branch = typeof sp.branch === "string" ? sp.branch : "";
        const [board, records, expected, branches] = await Promise.all([
          dayBoard(ctx, to),
          recordsBetween(ctx, from, to),
          expectedDays(ctx, from, to),
          listBranches(ctx),
        ]);
        const people = board.filter((b) => !branch || b.branch_id === branch);
        const ids = new Set(people.map((p) => p.id));
        const inScope = records.filter((r) => ids.has(r.employee_id));
        const rows = buildReport(
          people.map((p) => p.id),
          inScope,
          expected.filter((e) => ids.has(e.employee_id)),
          today,
        );
        const names = new Map(people.map((p) => [p.id, p.full_name]));
        const total = rows.reduce(
          (t, r) => ({
            worked: t.worked + r.workedMs,
            absences: t.absences + r.absences,
            late: t.late + r.lateDays,
            overtime: t.overtime + r.overtimeMinutes,
          }),
          { worked: 0, absences: 0, late: 0, overtime: 0 },
        );
        const weeks = latenessByWeek(inScope, from, to);
        const query = new URLSearchParams({ from, to }).toString();
        return (
          <>
            {header}
            <div className="grid gap-6">
              <form className="flex flex-wrap items-end gap-3" action="">
                <label className="grid gap-1 text-sm">
                  <span className="font-medium">From</span>
                  <Input name="from" type="date" max={today} defaultValue={from} className="w-44" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="font-medium">To</span>
                  <Input name="to" type="date" max={today} defaultValue={to} className="w-44" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="font-medium">Branch</span>
                  <NativeSelect name="branch" defaultValue={branch} className="w-48">
                    <option value="">All branches</option>
                    {branches
                      .filter((b) => !b.archived_at)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </NativeSelect>
                </label>
                <Button type="submit" variant="outline">
                  Show
                </Button>
                <Button variant="ghost" asChild>
                  <a href={`/w/${slug}/attendance/export?${query}`}>
                    <DownloadIcon /> Download records
                  </a>
                </Button>
              </form>
              {note ? <Alert variant="info">{note}</Alert> : null}

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { label: "Hours worked", value: durationLabel(total.worked) },
                  { label: "Absences", value: String(total.absences) },
                  { label: "Late arrivals", value: String(total.late) },
                  { label: "Overtime", value: durationLabel(total.overtime * 60_000) },
                ].map((i) => (
                  <Card key={i.label}>
                    <CardContent className="grid gap-1 p-4">
                      <span className="text-muted-foreground text-xs">{i.label}</span>
                      <span className="text-xl font-semibold">{i.value}</span>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <section aria-labelledby="by-person" className="grid gap-2">
                <h2 id="by-person" className="font-heading text-lg font-bold">
                  By staff member
                </h2>
                <p className="text-muted-foreground text-xs">
                  An absence is a working day before today with no clock-in. Approved leave
                  isn&apos;t taken into account yet.
                </p>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff member</TableHead>
                        <TableHead className="text-right">Days worked</TableHead>
                        <TableHead className="text-right">Absences</TableHead>
                        <TableHead className="text-right">Hours</TableHead>
                        <TableHead className="text-right">Late</TableHead>
                        <TableHead className="text-right">Left early</TableHead>
                        <TableHead className="text-right">Overtime</TableHead>
                        <TableHead className="text-right">By hand or corrected</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.employeeId}>
                          <TableCell>
                            <Link
                              href={`/w/${slug}/attendance/staff/${r.employeeId}?month=${to.slice(0, 7)}`}
                              className="font-medium hover:underline"
                            >
                              {names.get(r.employeeId)}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right">
                            {r.daysWorked}
                            <span className="text-muted-foreground"> / {r.scheduledDays}</span>
                          </TableCell>
                          <TableCell className="text-right">{r.absences}</TableCell>
                          <TableCell className="text-right">{durationLabel(r.workedMs)}</TableCell>
                          <TableCell className="text-right">
                            {r.lateDays}
                            {r.lateDays ? (
                              <span className="text-muted-foreground">
                                {" "}
                                (avg {Math.round(r.lateMinutes / r.lateDays)} min)
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right">{r.leftEarlyDays}</TableCell>
                          <TableCell className="text-right">
                            {r.overtimeMinutes ? durationLabel(r.overtimeMinutes * 60_000) : "—"}
                          </TableCell>
                          <TableCell className="text-right">{r.byHand}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>

              <section aria-labelledby="trend" className="grid gap-2">
                <h2 id="trend" className="font-heading text-lg font-bold">
                  Late arrivals by week
                </h2>
                <Table className="max-w-md">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Week of</TableHead>
                      <TableHead className="text-right">Days worked</TableHead>
                      <TableHead className="text-right">Late arrivals</TableHead>
                      <TableHead className="text-right">Share late</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {weeks.map((w) => (
                      <TableRow key={w.week}>
                        <TableCell>
                          {formatDate(w.week, { day: "numeric", month: "short" })}
                        </TableCell>
                        <TableCell className="text-right">{w.days}</TableCell>
                        <TableCell className="text-right">{w.late}</TableCell>
                        <TableCell className="text-right">
                          {w.days ? `${Math.round((w.late / w.days) * 100)}%` : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
