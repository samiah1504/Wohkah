import type { Metadata } from "next";
import { CalendarDaysIcon, ContactIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { ActionButton } from "@/components/action-forms";
import { EmptyState } from "@/components/ui/display";
import { LEAVE_COPY } from "@/lib/copy/leave";
import { addDays } from "@/modules/attendance/lib";
import { todayIn } from "@/lib/dates";
import {
  leaveBalances,
  leaveCalendar,
  leaveRequests,
  leaveTypes,
  myEmployeeId,
} from "@/modules/leave/server/queries";
import { cancelLeave } from "@/modules/leave/server/actions";
import { RequestLeaveDialog } from "@/modules/leave/components/leave-forms";
import {
  BalanceCards,
  LeaveStatus,
  LeaveSummary,
  leaveDates,
} from "@/modules/leave/components/lists";

export const metadata: Metadata = { title: LEAVE_COPY.myTitle };

export default function MyLeavePage(props: PageProps<"/w/[slug]/attendance/leave">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const today = todayIn(ctx.company.timezone);
        const year = Number(today.slice(0, 4));
        const header = (
          <PageHeader
            title={LEAVE_COPY.myTitle}
            description="Ask for leave, see how many days you have left and check your requests."
          />
        );
        const employeeId = await myEmployeeId(ctx);
        if (!employeeId) {
          return (
            <>
              {header}
              <EmptyState
                icon={<ContactIcon />}
                title="No staff record linked to your sign-in"
                description="When the business links your staff record to your sign-in, you can ask for leave here."
              />
            </>
          );
        }
        const [types, balances, requests, off] = await Promise.all([
          leaveTypes(ctx),
          leaveBalances(ctx, year),
          leaveRequests(ctx, { employeeId, limit: 50 }),
          leaveCalendar(ctx, today, addDays(today, 30)),
        ]);
        const mine = new Map(
          balances.filter((b) => b.employee_id === employeeId).map((b) => [b.leave_type_id, b]),
        );
        const typeName = new Map(types.map((t) => [t.id, t.name]));
        const cards = types
          .filter((t) => t.days_per_year !== null && mine.has(t.id))
          .map((t) => ({ id: t.id, name: t.name, ...mine.get(t.id)! }));
        const options = types.map((t) => {
          const b = mine.get(t.id);
          return { id: t.id, name: t.name, left: b ? b.balance - b.pending : null };
        });
        const teammates = off.filter((o) => o.employee_id !== employeeId);
        return (
          <>
            {header}
            <div className="grid max-w-3xl gap-8">
              <div>
                <RequestLeaveDialog slug={slug} types={options} today={today} />
              </div>
              {cards.length ? (
                <section aria-labelledby="balance" className="grid gap-3">
                  <h2 id="balance" className="font-heading text-lg font-bold">
                    Your leave balance for {year}
                  </h2>
                  <BalanceCards items={cards} />
                </section>
              ) : null}
              <section aria-labelledby="requests" className="grid gap-3">
                <h2 id="requests" className="font-heading text-lg font-bold">
                  Your requests
                </h2>
                {requests.length ? (
                  <ul className="grid gap-2">
                    {requests.map((r) => {
                      const canCancel =
                        r.status === "pending" || (r.status === "approved" && r.start_date > today);
                      return (
                        <li key={r.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                          <span>
                            <LeaveSummary
                              r={r}
                              typeName={typeName.get(r.leave_type_id) ?? "Leave"}
                            />{" "}
                            <LeaveStatus status={r.status} />
                            {r.decision_note ? (
                              <span className="text-muted-foreground block">
                                Note from your manager: {r.decision_note}
                              </span>
                            ) : null}
                          </span>
                          {canCancel ? (
                            <span>
                              <ActionButton
                                action={cancelLeave}
                                hidden={{ slug, id: r.id }}
                                variant="outline"
                                size="sm"
                                confirm="Cancel this leave? Any days already taken from your balance are given back."
                              >
                                Cancel request
                              </ActionButton>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<CalendarDaysIcon />}
                    title="No leave requests yet"
                    description="When you ask for leave, you'll see it here with your manager's answer."
                  />
                )}
              </section>
              {teammates.length ? (
                <section aria-labelledby="team" className="grid gap-3">
                  <h2 id="team" className="font-heading text-lg font-bold">
                    Colleagues off in the next 30 days
                  </h2>
                  <ul className="grid gap-1 text-sm">
                    {teammates.map((o) => (
                      <li key={o.request_id}>
                        <strong>{o.full_name}</strong>: {leaveDates(o)}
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
