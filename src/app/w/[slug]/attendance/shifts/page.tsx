import type { Metadata } from "next";
import { CalendarDaysIcon, ContactIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { ActionButton } from "@/components/action-forms";
import { Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate, todayIn } from "@/lib/dates";
import { ATTENDANCE_COPY, SWAP_STATUS } from "@/lib/copy/attendance";
import {
  expectedDays,
  myEmployeeId,
  shiftsBetween,
  swapColleagues,
  swapRequests,
} from "@/modules/attendance/server/queries";
import { addDays, hhmm } from "@/modules/attendance/lib";
import { timeIn } from "@/modules/attendance/components/records";
import { SwapRequestDialog } from "@/modules/attendance/components/schedule";
import { answerSwap, cancelSwap } from "@/modules/attendance/server/actions";

export const metadata: Metadata = { title: ATTENDANCE_COPY.shiftsTitle };

export default function MyShiftsPage(props: PageProps<"/w/[slug]/attendance/shifts">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const tz = ctx.company.timezone;
        const header = (
          <PageHeader
            title={ATTENDANCE_COPY.shiftsTitle}
            description="When you're expected at work over the next two weeks, and shift swaps with colleagues."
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
        const employeeId = await myEmployeeId(ctx);
        if (!employeeId) {
          return (
            <>
              {header}
              <EmptyState
                icon={<ContactIcon />}
                title="No staff record linked to your sign-in"
                description="When the business links your staff record to your sign-in, your shifts show here."
              />
            </>
          );
        }
        const today = todayIn(tz);
        const until = addDays(today, 13);
        const [expected, shifts, futureShifts, colleagues, swaps] = await Promise.all([
          expectedDays(ctx, today, until),
          shiftsBetween(ctx, today, until),
          shiftsBetween(ctx, today, addDays(today, 60)),
          swapColleagues(ctx),
          swapRequests(ctx),
        ]);
        const mine = expected.filter((e) => e.employee_id === employeeId);
        const myShift = new Map(
          shifts.filter((s) => s.employee_id === employeeId).map((s) => [s.work_date, s]),
        );
        const shiftById = new Map(futureShifts.map((s) => [s.id, s]));
        const label = (id: string | null) => {
          const s = id ? shiftById.get(id) : undefined;
          return s
            ? `${formatDate(s.work_date, { weekday: "short", day: "numeric", month: "short" })}, ${hhmm(s.start_time)}–${hhmm(s.end_time)}`
            : "a shift";
        };
        const names = new Map(colleagues.map((c) => [c.id, c.full_name]));
        const colleagueOptions = colleagues.map((c) => ({
          id: c.id,
          name: c.full_name,
          shifts: futureShifts
            .filter((s) => s.employee_id === c.id && !s.day_off)
            .map((s) => ({ id: s.id, label: label(s.id) })),
        }));
        const openSwapFor = new Set(
          swaps
            .filter((s) => ["with_colleague", "with_manager"].includes(s.status))
            .map((s) => s.shift_id),
        );
        const incoming = swaps.filter(
          (s) => s.colleague_id === employeeId && s.status === "with_colleague",
        );
        const outgoing = swaps.filter((s) => s.requester_id === employeeId).slice(0, 10);
        return (
          <>
            {header}
            <div className="grid max-w-2xl gap-8">
              {incoming.length ? (
                <section aria-labelledby="asked" className="grid gap-2">
                  <h2 id="asked" className="font-heading text-lg font-bold">
                    Colleagues asking you to swap
                  </h2>
                  <ul className="grid gap-2">
                    {incoming.map((r) => (
                      <li key={r.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                        <span>
                          <strong>{names.get(r.requester_id) ?? "A colleague"}</strong> asks you to
                          take {label(r.shift_id)}
                          {r.colleague_shift_id
                            ? `, and they take your ${label(r.colleague_shift_id)}`
                            : ""}
                          .
                          {r.reason ? (
                            <span className="text-muted-foreground block">{r.reason}</span>
                          ) : null}
                        </span>
                        <span className="flex gap-2">
                          <ActionButton
                            action={answerSwap}
                            hidden={{ slug, id: r.id, answer: "yes" }}
                            variant="default"
                          >
                            Agree
                          </ActionButton>
                          <ActionButton
                            action={answerSwap}
                            hidden={{ slug, id: r.id, answer: "no" }}
                            variant="ghost"
                          >
                            Say no
                          </ActionButton>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section aria-labelledby="next" className="grid gap-2">
                <h2 id="next" className="font-heading text-lg font-bold">
                  Next two weeks
                </h2>
                {mine.length === 0 ? (
                  <EmptyState
                    icon={<CalendarDaysIcon />}
                    title="Nothing scheduled"
                    description="Ask your manager about your working hours."
                  />
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {mine.map((d) => {
                      const s = myShift.get(d.work_date);
                      return (
                        <li
                          key={d.work_date}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                        >
                          <span>
                            <span className="inline-block w-32 font-medium">
                              {formatDate(d.work_date, {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              })}
                            </span>
                            {d.scheduled && d.starts_at && d.ends_at
                              ? `${timeIn(d.starts_at, tz)}–${timeIn(d.ends_at, tz)}`
                              : d.source === "holiday"
                                ? "Public holiday"
                                : d.source === "leave"
                                  ? "On leave"
                                  : "Day off"}
                            {s && !s.day_off ? (
                              <Badge variant="neutral" className="ml-2">
                                Shift
                              </Badge>
                            ) : null}
                          </span>
                          {s && !s.day_off && colleagues.length ? (
                            openSwapFor.has(s.id) ? (
                              <span className="text-muted-foreground text-xs">Swap requested</span>
                            ) : (
                              <SwapRequestDialog
                                slug={slug}
                                shiftId={s.id}
                                shiftLabel={label(s.id)}
                                colleagues={colleagueOptions}
                              />
                            )
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {outgoing.length ? (
                <section aria-labelledby="mine" className="grid gap-2">
                  <h2 id="mine" className="font-heading text-lg font-bold">
                    Your swap requests
                  </h2>
                  <ul className="grid gap-2">
                    {outgoing.map((r) => {
                      const st = SWAP_STATUS[r.status]!;
                      return (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                        >
                          <span>
                            {label(r.shift_id)} with {names.get(r.colleague_id) ?? "a colleague"}{" "}
                            <Badge variant={st.variant}>{st.label}</Badge>
                          </span>
                          {["with_colleague", "with_manager"].includes(r.status) ? (
                            <ActionButton
                              action={cancelSwap}
                              hidden={{ slug, id: r.id }}
                              variant="ghost"
                            >
                              Cancel
                            </ActionButton>
                          ) : null}
                        </li>
                      );
                    })}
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
