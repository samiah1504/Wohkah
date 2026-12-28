import type { Metadata } from "next";
import { GiftIcon, WalletIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { ActionButton } from "@/components/action-forms";
import { Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate, todayIn } from "@/lib/dates";
import { ADVANCE_STATUS, SALARY_COPY } from "@/lib/copy/salaries";
import {
  addMonths,
  adjustments,
  advances,
  monthLabel,
  monthStart,
  staffList,
} from "@/modules/salaries/server/queries";
import { removeAdjustment, stopAdvance } from "@/modules/salaries/server/actions";
import { AdjustmentDialog, AdvanceDialog } from "@/modules/salaries/components/forms";
import { MonthLinks, Money } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.adjustmentsTitle };

export default function AdjustmentsPage(props: PageProps<"/w/[slug]/salaries/adjustments">) {
  return (
    <TenantPage params={props.params} anyOf={["salaries.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const header = (
          <PageHeader
            title={SALARY_COPY.adjustmentsTitle}
            description="One-off bonuses and deductions for a month, and salary advances repaid from salary."
          />
        );
        if (!hasFeature(ctx, "full_salaries")) {
          return (
            <>
              {header}
              <UpgradePrompt
                prompt={featurePrompt(slug, ctx.plan.code, "full_salaries")}
                canManage={can(ctx, "subscription.manage")}
              />
            </>
          );
        }
        const sp = await props.searchParams;
        const today = todayIn(ctx.company.timezone);
        const current = monthStart(today);
        const period =
          typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month)
            ? `${sp.month}-01`
            : current;
        const [list, advanceList, staff] = await Promise.all([
          adjustments(ctx, period),
          hasFeature(ctx, "salary_advances") ? advances(ctx) : Promise.resolve([]),
          staffList(ctx),
        ]);
        const canManage = can(ctx, "salaries.manage");
        const names = new Map(staff.map((s) => [s.id, s.full_name]));
        const others = staff
          .filter((s) => s.member_id !== ctx.memberId)
          .map((s) => ({ id: s.id, name: s.full_name }));
        return (
          <>
            {header}
            <div className="grid max-w-3xl gap-8">
              <section aria-labelledby="oneoff" className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="oneoff" className="font-heading text-lg font-bold">
                    {monthLabel(period)}
                  </h2>
                  <MonthLinks
                    href={(p) => `/w/${slug}/salaries/adjustments?month=${p.slice(0, 7)}`}
                    prev={addMonths(period, -1)}
                    prevLabel={monthLabel(addMonths(period, -1))}
                    next={addMonths(period, 1)}
                    nextLabel={monthLabel(addMonths(period, 1))}
                  />
                </div>
                {canManage ? (
                  <div className="flex flex-wrap gap-2">
                    <AdjustmentDialog slug={slug} staff={others} month={period} kind="earning" />
                    <AdjustmentDialog slug={slug} staff={others} month={period} kind="deduction" />
                  </div>
                ) : null}
                {list.length ? (
                  <ul className="grid gap-2">
                    {list.map((a) => (
                      <li
                        key={a.id}
                        className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                      >
                        <span className="grow">
                          <strong>{names.get(a.employee_id) ?? "Staff member"}</strong>: {a.label}{" "}
                          <Badge variant={a.kind === "earning" ? "success" : "neutral"}>
                            {a.kind === "earning" ? "Paid" : "Deducted"}
                          </Badge>
                          {a.note ? (
                            <span className="text-muted-foreground block">{a.note}</span>
                          ) : null}
                        </span>
                        <Money kobo={a.amount_kobo} className="font-semibold" />
                        {canManage && !a.run_id ? (
                          <ActionButton
                            action={removeAdjustment}
                            hidden={{ slug, id: a.id }}
                            variant="ghost"
                          >
                            Remove
                          </ActionButton>
                        ) : a.run_id ? (
                          <Badge variant="outline">In approved salaries</Badge>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<GiftIcon />}
                    title="Nothing extra this month"
                    description="Bonuses and one-off deductions you add are included when the month's salaries are prepared."
                  />
                )}
              </section>

              {hasFeature(ctx, "salary_advances") ? (
                <section aria-labelledby="advances" className="grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="advances" className="font-heading text-lg font-bold">
                      Salary advances
                    </h2>
                    {canManage ? (
                      <AdvanceDialog slug={slug} staff={others} month={current} today={today} />
                    ) : null}
                  </div>
                  {advanceList.length ? (
                    <ul className="grid gap-2">
                      {advanceList.map((a) => {
                        const st = ADVANCE_STATUS[a.status] ?? ADVANCE_STATUS.active!;
                        return (
                          <li
                            key={a.id}
                            className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                          >
                            <span className="grow">
                              <strong>{names.get(a.employee_id) ?? "Staff member"}</strong>:{" "}
                              <Money kobo={a.amount_kobo} /> given {formatDate(a.given_on)}{" "}
                              <Badge variant={st.variant}>{st.label}</Badge>
                              <span className="text-muted-foreground block">
                                <Money kobo={a.monthly_kobo} /> a month from{" "}
                                {monthLabel(a.first_period)}. Repaid so far:{" "}
                                <Money kobo={a.repaid_kobo} />; left:{" "}
                                <Money kobo={Math.max(a.amount_kobo - a.repaid_kobo, 0)} />.
                                {a.note ? ` ${a.note}` : ""}
                              </span>
                            </span>
                            {canManage && a.status === "active" ? (
                              <ActionButton
                                action={stopAdvance}
                                hidden={{ slug, id: a.id }}
                                variant="ghost"
                                confirm="Stop taking repayments for this advance? What's been repaid stays recorded."
                              >
                                Stop repayments
                              </ActionButton>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <EmptyState
                      icon={<WalletIcon />}
                      title="No salary advances"
                      description="Record money given before payday; repayments are taken from salary each month."
                    />
                  )}
                </section>
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
