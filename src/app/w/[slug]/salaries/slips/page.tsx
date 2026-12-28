import type { Metadata } from "next";
import Link from "next/link";
import { ReceiptTextIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { SALARY_COPY } from "@/lib/copy/salaries";
import { monthLabel, myEmployeeId, runStaff, runsFor } from "@/modules/salaries/server/queries";
import { Money } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.slipsTitle };

export default function SalarySlipsPage(props: PageProps<"/w/[slug]/salaries/slips">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const manager = can(ctx, "salaries.view");
        const header = (
          <PageHeader
            title={manager ? SALARY_COPY.slipsTitle : "Your salary slips"}
            description={
              manager
                ? "Salary slips for approved months. Staff see their own slips in their staff portal."
                : "Your salary slip for each month, once your business has approved the month's salaries."
            }
          />
        );
        if (!hasFeature(ctx, "salary_slips")) {
          return (
            <>
              {header}
              {manager ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "salary_slips")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : (
                <EmptyState
                  icon={<ReceiptTextIcon />}
                  title="Salary slips aren't available"
                  description="Your business's plan doesn't include salary slips. You can still see your salary payments."
                />
              )}
            </>
          );
        }
        const me = await myEmployeeId(ctx);
        const runs = await runsFor(ctx, { locked: true, limit: 24 });
        const mine = me
          ? await runStaff(
              runs.map((r) => r.id),
              me,
            )
          : [];
        const all = manager ? await runStaff(runs.map((r) => r.id)) : [];
        const runOf = new Map(runs.map((r) => [r.id, r]));
        return (
          <>
            {header}
            <div className="grid max-w-3xl gap-8">
              {me ? (
                <section aria-labelledby="mine" className="grid gap-2">
                  {manager ? (
                    <h2 id="mine" className="font-heading text-lg font-bold">
                      Your own salary slips
                    </h2>
                  ) : null}
                  {mine.length ? (
                    <ul className="grid gap-2">
                      {mine.map((s) => (
                        <li key={s.run_id}>
                          <Link
                            href={`/w/${slug}/salaries/slips/${s.run_id}/${s.employee_id}`}
                            className="hover:bg-muted/50 flex items-center justify-between rounded-lg border p-3 text-sm"
                          >
                            <span className="font-medium">
                              {monthLabel(runOf.get(s.run_id)!.period)}
                            </span>
                            <Money kobo={s.net_kobo} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      icon={<ReceiptTextIcon />}
                      title="No salary slips yet"
                      description="When your business approves a month's salaries, your slip shows here."
                    />
                  )}
                </section>
              ) : null}
              {manager ? (
                runs.length ? (
                  runs.map((r) => {
                    const people = all.filter((s) => s.run_id === r.id);
                    return (
                      <section key={r.id} className="grid gap-2">
                        <h2 className="font-heading text-lg font-bold">{monthLabel(r.period)}</h2>
                        <ul className="grid gap-1 text-sm sm:grid-cols-2">
                          {people.map((s) => (
                            <li key={s.employee_id}>
                              <Link
                                className="underline"
                                href={`/w/${slug}/salaries/slips/${r.id}/${s.employee_id}`}
                              >
                                {s.full_name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })
                ) : (
                  <EmptyState
                    icon={<ReceiptTextIcon />}
                    title="No approved months yet"
                    description="Salary slips appear here when a month's salaries are approved."
                  />
                )
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
