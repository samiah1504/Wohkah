import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2Icon, CalendarDaysIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { ActionButton } from "@/components/action-forms";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { todayIn } from "@/lib/dates";
import { LEAVE_COPY } from "@/lib/copy/leave";
import { addDays } from "@/modules/attendance/lib";
import {
  leaveCalendar,
  leaveRequests,
  leaveTypes,
  staffList,
  leaveBalances,
} from "@/modules/leave/server/queries";
import { cancelLeave as cancelLeaveAction, decideLeave } from "@/modules/leave/server/actions";
import { DeclineLeaveDialog, RecordLeaveDialog } from "@/modules/leave/components/leave-forms";
import { LeaveStatus, LeaveSummary, leaveDates } from "@/modules/leave/components/lists";

export const metadata: Metadata = { title: LEAVE_COPY.title };

export default function LeavePage(props: PageProps<"/w/[slug]/leave">) {
  return (
    <TenantPage params={props.params} anyOf={["leave.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const today = todayIn(ctx.company.timezone);
        const [types, pending, recent, off, staff, balances] = await Promise.all([
          leaveTypes(ctx, { includeArchived: true }),
          leaveRequests(ctx, { status: ["pending"] }),
          leaveRequests(ctx, { status: ["approved", "declined", "cancelled"], limit: 30 }),
          leaveCalendar(ctx, today, addDays(today, 60)),
          staffList(ctx),
          leaveBalances(ctx, Number(today.slice(0, 4))),
        ]);
        const typeName = new Map(types.map((t) => [t.id, t.name]));
        const names = new Map(staff.map((s) => [s.id, s.full_name]));
        const canManage = can(ctx, "leave.manage");
        const ownId = staff.find((s) => s.member_id === ctx.memberId)?.id;
        const approvedOff = off.filter((o) => o.status === "approved");
        const othersOff = (r: { employee_id: string; start_date: string; end_date: string }) =>
          approvedOff.filter(
            (o) =>
              o.employee_id !== r.employee_id &&
              o.start_date <= r.end_date &&
              o.end_date >= r.start_date,
          );
        const left = (r: { employee_id: string; leave_type_id: string }) => {
          const b = balances.find(
            (x) => x.employee_id === r.employee_id && x.leave_type_id === r.leave_type_id,
          );
          return b ? b.balance - b.pending : null;
        };
        const offToday = approvedOff.filter((o) => o.start_date <= today && o.end_date >= today);
        return (
          <>
            <PageHeader
              title={LEAVE_COPY.title}
              description={LEAVE_COPY.description}
              actions={
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <Link href={`/w/${slug}/leave/balances`}>Leave balances</Link>
                  </Button>
                  {canManage ? (
                    <RecordLeaveDialog
                      slug={slug}
                      today={today}
                      staff={staff
                        .filter((s) => s.id !== ownId)
                        .map((s) => ({ id: s.id, name: s.full_name }))}
                      types={types
                        .filter((t) => !t.archived_at)
                        .map((t) => ({ id: t.id, name: t.name, left: null }))}
                    />
                  ) : null}
                </div>
              }
            />
            <div className="grid max-w-3xl gap-8">
              <p className="text-sm">
                <strong>{offToday.length}</strong> on leave today
                {offToday.length ? `: ${offToday.map((o) => o.full_name).join(", ")}` : ""}.
              </p>
              <section aria-labelledby="waiting" className="grid gap-2">
                <h2 id="waiting" className="font-heading text-lg font-bold">
                  Waiting for you{pending.length ? ` (${pending.length})` : ""}
                </h2>
                {pending.length ? (
                  <ul className="grid gap-2">
                    {pending.map((r) => {
                      const name = names.get(r.employee_id) ?? "Staff member";
                      const clash = othersOff(r);
                      const remaining = left(r);
                      return (
                        <li key={r.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                          <span>
                            <strong>{name}</strong>:{" "}
                            <LeaveSummary
                              r={r}
                              typeName={typeName.get(r.leave_type_id) ?? "Leave"}
                            />
                            {remaining !== null ? (
                              <span className="text-muted-foreground block">
                                {remaining} day{remaining === 1 ? "" : "s"} of this leave left, not
                                counting this request.
                              </span>
                            ) : null}
                            {r.reason ? <span className="block">“{r.reason}”</span> : null}
                            <span className="text-muted-foreground block">
                              {clash.length
                                ? `Also off then: ${clash.map((c) => `${c.full_name} (${leaveDates(c)})`).join(", ")}.`
                                : "Nobody else is on approved leave then."}
                            </span>
                          </span>
                          {canManage && r.employee_id !== ownId ? (
                            <span className="flex gap-2">
                              <ActionButton
                                action={decideLeave}
                                hidden={{ slug, id: r.id, answer: "yes" }}
                                variant="default"
                              >
                                Approve
                              </ActionButton>
                              <DeclineLeaveDialog slug={slug} id={r.id} name={name} />
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<CheckCircle2Icon />}
                    title="No leave requests waiting"
                    description="When staff ask for leave from their staff portal, the requests show here."
                  />
                )}
              </section>
              <section aria-labelledby="upcoming" className="grid gap-2">
                <h2 id="upcoming" className="font-heading text-lg font-bold">
                  Who&apos;s off in the next 60 days
                </h2>
                {approvedOff.length ? (
                  <ul className="grid gap-1 text-sm">
                    {approvedOff.map((o) => (
                      <li key={o.request_id}>
                        <strong>{o.full_name}</strong>: {leaveDates(o)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon={<CalendarDaysIcon />} title="Nobody is on approved leave" />
                )}
              </section>
              {recent.length ? (
                <section aria-labelledby="answered" className="grid gap-2">
                  <h2 id="answered" className="font-heading text-lg font-bold">
                    Recent
                  </h2>
                  <ul className="grid gap-2">
                    {recent.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm"
                      >
                        <span>
                          <strong>{names.get(r.employee_id) ?? "Staff member"}</strong>:{" "}
                          <LeaveSummary r={r} typeName={typeName.get(r.leave_type_id) ?? "Leave"} />{" "}
                          <LeaveStatus status={r.status} />
                        </span>
                        {canManage && r.status === "approved" && r.employee_id !== ownId ? (
                          <ActionButton
                            action={cancelLeaveAction}
                            hidden={{ slug, id: r.id }}
                            confirm="Cancel this leave? The days are given back and the staff member is told."
                          >
                            Cancel leave
                          </ActionButton>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
