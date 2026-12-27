import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { ActionButton } from "@/components/action-forms";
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
import { ATTENDANCE_COPY, WEEKDAY_SHORT } from "@/lib/copy/attendance";
import {
  businessHours,
  expectedDays,
  shiftsBetween,
  staffHours,
  staffNames,
  swapRequests,
} from "@/modules/attendance/server/queries";
import { addDays, hhmm, weekStart } from "@/modules/attendance/lib";
import { ShiftDialog, StaffHoursDialog } from "@/modules/attendance/components/schedule";
import { decideSwap } from "@/modules/attendance/server/actions";

export const metadata: Metadata = { title: ATTENDANCE_COPY.schedulesTitle };

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function daysLabel(days: number[]) {
  return WEEK_ORDER.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_SHORT[d])
    .join(", ");
}

export default function SchedulesPage(props: PageProps<"/w/[slug]/attendance/schedules">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const header = (
          <PageHeader
            title={ATTENDANCE_COPY.schedulesTitle}
            description="Regular working hours for each person, and the weekly roster. A shift on the roster replaces someone's regular hours for that day."
          />
        );
        if (!hasFeature(ctx, "full_attendance")) {
          return (
            <>
              {header}
              <UpgradePrompt
                prompt={featurePrompt(slug, ctx.plan.code, "full_attendance")}
                canManage={can(ctx, "subscription.manage")}
              />
            </>
          );
        }
        const sp = await props.searchParams;
        const today = todayIn(ctx.company.timezone);
        const week =
          typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)
            ? weekStart(sp.week)
            : weekStart(today);
        const weekEnd = addDays(week, 6);
        const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i));
        const [staff, expected, shifts, hours, business, swaps] = await Promise.all([
          staffNames(ctx),
          expectedDays(ctx, week, weekEnd),
          shiftsBetween(ctx, week, weekEnd),
          staffHours(ctx),
          businessHours(ctx),
          swapRequests(ctx, { open: true }),
        ]);
        const canManage = can(ctx, "attendance.manage");
        const people = staff.filter((s) => ["active", "onboarding", "on_leave"].includes(s.status));
        const nameOf = new Map(staff.map((s) => [s.id, s.full_name]));
        const exp = new Map(expected.map((e) => [`${e.employee_id}:${e.work_date}`, e]));
        const shiftOf = new Map(shifts.map((s) => [`${s.employee_id}:${s.work_date}`, s]));
        const toApprove = swaps.filter((s) => s.status === "with_manager");
        const allShifts = await shiftsBetween(ctx, today, addDays(today, 60));
        const shiftById = new Map([...shifts, ...allShifts].map((s) => [s.id, s]));
        const shiftLabel = (id: string | null) => {
          const s = id ? shiftById.get(id) : undefined;
          return s
            ? `${formatDate(s.work_date, { weekday: "short", day: "numeric", month: "short" })} ${hhmm(s.start_time)}–${hhmm(s.end_time)}`
            : "";
        };
        return (
          <>
            {header}
            <div className="grid gap-8">
              {toApprove.length ? (
                <section aria-labelledby="swaps" className="grid gap-3">
                  <h2 id="swaps" className="font-heading text-lg font-bold">
                    Shift swaps to approve
                  </h2>
                  <ul className="grid gap-2">
                    {toApprove.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                      >
                        <span>
                          <strong>{nameOf.get(r.colleague_id)}</strong> takes{" "}
                          <strong>{nameOf.get(r.requester_id)}</strong>&apos;s shift on{" "}
                          {shiftLabel(r.shift_id)}
                          {r.colleague_shift_id
                            ? `, and ${nameOf.get(r.requester_id)} takes ${shiftLabel(r.colleague_shift_id)}`
                            : ""}
                          .
                          {r.reason ? (
                            <span className="text-muted-foreground block">{r.reason}</span>
                          ) : null}
                        </span>
                        {canManage ? (
                          <span className="flex gap-2">
                            <ActionButton
                              action={decideSwap}
                              hidden={{ slug, id: r.id, answer: "yes" }}
                              variant="default"
                            >
                              Approve
                            </ActionButton>
                            <ActionButton
                              action={decideSwap}
                              hidden={{ slug, id: r.id, answer: "no" }}
                              variant="ghost"
                            >
                              Decline
                            </ActionButton>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section aria-labelledby="roster" className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="roster" className="font-heading text-lg font-bold">
                    Roster: week of {formatDate(week, { day: "numeric", month: "long" })}
                  </h2>
                  <nav aria-label="Week" className="flex items-center gap-1">
                    <Link
                      href={`/w/${slug}/attendance/schedules?week=${addDays(week, -7)}`}
                      className="hover:bg-subtle rounded-md p-1.5"
                      aria-label="Previous week"
                    >
                      <ChevronLeftIcon className="size-4" />
                    </Link>
                    <Link
                      href={`/w/${slug}/attendance/schedules`}
                      className="text-sm underline-offset-4 hover:underline"
                    >
                      This week
                    </Link>
                    <Link
                      href={`/w/${slug}/attendance/schedules?week=${addDays(week, 7)}`}
                      className="hover:bg-subtle rounded-md p-1.5"
                      aria-label="Next week"
                    >
                      <ChevronRightIcon className="size-4" />
                    </Link>
                  </nav>
                </div>
                <p className="text-muted-foreground text-xs">
                  Shifts are in bold. Other days show regular hours.
                  {canManage ? " Tap a day to set a shift or a day off." : ""}
                </p>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff member</TableHead>
                        {dates.map((d) => (
                          <TableHead key={d} className={d === today ? "text-primary" : undefined}>
                            {formatDate(d, { weekday: "short", day: "numeric" })}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {people.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium whitespace-nowrap">
                            {p.full_name}
                          </TableCell>
                          {dates.map((d) => {
                            const e = exp.get(`${p.id}:${d}`);
                            const s = shiftOf.get(`${p.id}:${d}`);
                            const label = s ? (
                              <strong>
                                {s.day_off
                                  ? "Day off"
                                  : `${hhmm(s.start_time)}–${hhmm(s.end_time)}`}
                              </strong>
                            ) : e?.source === "holiday" ? (
                              <span className="text-muted-foreground">Holiday</span>
                            ) : e?.source === "leave" ? (
                              <span className="text-muted-foreground">On leave</span>
                            ) : e?.scheduled ? (
                              <span className="text-muted-foreground">
                                {new Date(e.starts_at!).toLocaleTimeString("en-GB", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: ctx.company.timezone,
                                })}
                                –
                                {new Date(e.ends_at!).toLocaleTimeString("en-GB", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: ctx.company.timezone,
                                })}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Off</span>
                            );
                            return (
                              <TableCell key={d} className="min-w-24 p-1 align-top">
                                {canManage ? (
                                  <ShiftDialog
                                    slug={slug}
                                    employee={{ id: p.id, name: p.full_name }}
                                    date={d}
                                    dateLabel={formatDate(d, {
                                      weekday: "long",
                                      day: "numeric",
                                      month: "long",
                                    })}
                                    shift={
                                      s
                                        ? {
                                            id: s.id,
                                            start: hhmm(s.start_time),
                                            end: hhmm(s.end_time),
                                            dayOff: s.day_off,
                                            note: s.note,
                                          }
                                        : null
                                    }
                                    label={label}
                                  />
                                ) : (
                                  <span className="px-1.5 text-xs">{label}</span>
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>

              <section aria-labelledby="hours" className="grid gap-3">
                <h2 id="hours" className="font-heading text-lg font-bold">
                  Regular working hours
                </h2>
                <p className="text-muted-foreground text-sm">
                  Your business works {daysLabel(business.working_days)},{" "}
                  {hhmm(business.work_start)} to {hhmm(business.work_end)} (change this in Business
                  profile). Set different hours for anyone who works other days or times.
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff member</TableHead>
                      <TableHead>Days</TableHead>
                      <TableHead>Hours</TableHead>
                      {canManage ? <TableHead className="text-right">Actions</TableHead> : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {people.map((p) => {
                      const h = hours.get(p.id);
                      const days = h?.working_days ?? business.working_days;
                      const start = hhmm(h?.start_time ?? business.work_start);
                      const end = hhmm(h?.end_time ?? business.work_end);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.full_name}</TableCell>
                          <TableCell>{daysLabel(days)}</TableCell>
                          <TableCell>
                            {start}–{end}
                            {h ? null : (
                              <span className="text-muted-foreground text-xs">
                                {" "}
                                (business hours)
                              </span>
                            )}
                          </TableCell>
                          {canManage ? (
                            <TableCell className="text-right">
                              <StaffHoursDialog
                                slug={slug}
                                employee={{ id: p.id, name: p.full_name }}
                                hours={{ days, start, end }}
                                custom={Boolean(h)}
                              />
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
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
