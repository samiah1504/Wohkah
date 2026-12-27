import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon, UsersIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui/display";
import { Input } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/permissions";
import { ATTENDANCE_COPY, FLAG_HINT, durationLabel } from "@/lib/copy/attendance";
import { formatDate, msUntil, todayIn } from "@/lib/dates";
import { dayBoard, expectedDays, locationNames } from "@/modules/attendance/server/queries";
import { hasFeature } from "@/lib/entitlements";
import {
  Flags,
  StatusBadge,
  recordDuration,
  timeIn,
} from "@/modules/attendance/components/records";
import { ManualRecordDialog } from "@/modules/attendance/components/manage";

export const metadata: Metadata = { title: ATTENDANCE_COPY.todayTitle };

export default function TodayPage(props: PageProps<"/w/[slug]/attendance/today">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.view"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const tz = ctx.company.timezone;
        const today = todayIn(tz);
        const date =
          typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today
            ? sp.date
            : today;
        const slug = ctx.company.slug;
        const scheduling = hasFeature(ctx, "full_attendance");
        const [board, locations, expected] = await Promise.all([
          dayBoard(ctx, date),
          locationNames(ctx),
          scheduling ? expectedDays(ctx, date, date) : Promise.resolve([]),
        ]);
        const expectedOf = new Map(expected.map((e) => [e.employee_id, e]));
        // Expected today but not in: absent once the day is over, otherwise late once past their start.
        const missing = (id: string) => {
          const e = expectedOf.get(id);
          if (!e?.scheduled || !e.starts_at) return null;
          if (date < today) return "Absent";
          return msUntil(e.starts_at) < 0 ? "Not in yet" : null;
        };
        const atWork = board.filter((b) => b.record?.status === "open").length;
        const came = board.filter((b) => b.record).length;
        const flagged = board.filter((b) => b.record && b.record.flags.length > 0).length;
        const canManage = can(ctx, "attendance.manage");
        // A manager can't record their own attendance by hand.
        const others = board
          .filter((b) => b.member_id !== ctx.memberId)
          .map((b) => ({ id: b.id, name: b.full_name }));
        return (
          <>
            <PageHeader
              title={
                date === today ? ATTENDANCE_COPY.todayTitle : `Attendance on ${formatDate(date)}`
              }
              description="Who clocked in, when, and where."
              actions={
                <span className="flex flex-wrap gap-2">
                  {scheduling ? (
                    <Button variant="outline" asChild>
                      <a
                        href={`/w/${slug}/attendance/export?from=${date.slice(0, 7)}-01&to=${date}`}
                      >
                        <DownloadIcon /> Download this month
                      </a>
                    </Button>
                  ) : null}
                  {canManage ? <ManualRecordDialog slug={slug} staff={others} date={date} /> : null}
                </span>
              }
            />
            <div className="grid gap-4">
              <form className="flex flex-wrap items-center gap-2" action="">
                <label htmlFor="board-date" className="text-sm font-medium">
                  Day
                </label>
                <Input
                  id="board-date"
                  name="date"
                  type="date"
                  max={today}
                  defaultValue={date}
                  className="w-44"
                />
                <Button type="submit" variant="outline" size="sm">
                  Show
                </Button>
                {date !== today ? (
                  <Link
                    href={`/w/${slug}/attendance/today`}
                    className="text-primary text-sm underline"
                  >
                    Back to today
                  </Link>
                ) : null}
              </form>
              <div className="grid grid-cols-3 gap-3 md:max-w-xl">
                {[
                  { label: date === today ? "At work now" : "Still clocked in", value: atWork },
                  { label: "Clocked in", value: `${came} of ${board.length}` },
                  { label: "Flagged", value: flagged },
                ].map((s) => (
                  <Card key={s.label}>
                    <CardContent className="grid gap-1 p-4">
                      <span className="text-muted-foreground text-xs">{s.label}</span>
                      <span className="text-xl font-semibold">{s.value}</span>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {flagged > 0 ? <p className="text-muted-foreground text-xs">{FLAG_HINT}</p> : null}
              {board.length === 0 ? (
                <EmptyState
                  icon={<UsersIcon />}
                  title="No staff to show"
                  description="Staff you're allowed to see will show here."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff member</TableHead>
                      <TableHead>In</TableHead>
                      <TableHead>Out</TableHead>
                      <TableHead className="hidden md:table-cell">Where</TableHead>
                      <TableHead className="hidden sm:table-cell">Time</TableHead>
                      <TableHead>Status</TableHead>
                      {canManage ? <TableHead className="text-right">Actions</TableHead> : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {board.map((b) => {
                      const r = b.record;
                      const ms = r ? recordDuration(r) : null;
                      return (
                        <TableRow key={b.id}>
                          <TableCell>
                            <Link
                              href={`/w/${slug}/attendance/staff/${b.id}?month=${date.slice(0, 7)}`}
                              className="font-medium hover:underline"
                            >
                              {b.full_name}
                            </Link>
                            {b.job_title ? (
                              <p className="text-muted-foreground text-xs">{b.job_title}</p>
                            ) : null}
                          </TableCell>
                          <TableCell>{r ? timeIn(r.clock_in_at, tz) : "—"}</TableCell>
                          <TableCell>{r ? timeIn(r.clock_out_at, tz) : "—"}</TableCell>
                          <TableCell className="hidden md:table-cell">
                            {(r?.in_location_id && locations.names.get(r.in_location_id)) || "—"}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            {ms === null ? "—" : durationLabel(ms)}
                          </TableCell>
                          <TableCell>
                            {r ? (
                              <span className="flex flex-wrap items-center gap-1">
                                <StatusBadge record={r} />
                                <Flags record={r} />
                              </span>
                            ) : b.status === "on_leave" ||
                              expectedOf.get(b.id)?.source === "leave" ? (
                              <Badge variant="neutral">On leave</Badge>
                            ) : missing(b.id) ? (
                              <Badge variant="warning">{missing(b.id)}</Badge>
                            ) : scheduling &&
                              expectedOf.get(b.id) &&
                              !expectedOf.get(b.id)!.scheduled ? (
                              <Badge variant="neutral">Day off</Badge>
                            ) : (
                              <Badge variant="outline">Not clocked in</Badge>
                            )}
                          </TableCell>
                          {canManage ? (
                            <TableCell className="text-right">
                              {!r && b.member_id !== ctx.memberId ? (
                                <ManualRecordDialog
                                  slug={slug}
                                  staff={others}
                                  date={date}
                                  employeeId={b.id}
                                />
                              ) : null}
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
