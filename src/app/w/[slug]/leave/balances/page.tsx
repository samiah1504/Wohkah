import type { Metadata } from "next";
import Link from "next/link";
import { UsersIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { todayIn } from "@/lib/dates";
import { LEAVE_COPY } from "@/lib/copy/leave";
import { leaveBalances, leaveTypes, staffList } from "@/modules/leave/server/queries";
import { AdjustBalanceDialog } from "@/modules/leave/components/leave-forms";

export const metadata: Metadata = { title: LEAVE_COPY.balancesTitle };

export default function BalancesPage(props: PageProps<"/w/[slug]/leave/balances">) {
  return (
    <TenantPage params={props.params} anyOf={["leave.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const sp = await props.searchParams;
        const thisYear = Number(todayIn(ctx.company.timezone).slice(0, 4));
        const asked = typeof sp.year === "string" ? Number(sp.year) : thisYear;
        const year =
          Number.isInteger(asked) && asked >= thisYear - 5 && asked <= thisYear + 1
            ? asked
            : thisYear;
        const [types, balances, staff] = await Promise.all([
          leaveTypes(ctx),
          leaveBalances(ctx, year),
          staffList(ctx),
        ]);
        const tracked = types.filter((t) => t.days_per_year !== null);
        const people = staff.filter((s) => balances.some((b) => b.employee_id === s.id));
        const canManage = can(ctx, "leave.manage");
        const cell = (employeeId: string, typeId: string) =>
          balances.find((b) => b.employee_id === employeeId && b.leave_type_id === typeId);
        return (
          <>
            <PageHeader
              title={`${LEAVE_COPY.balancesTitle} for ${year}`}
              description="Days left for each person. Days waiting for approval aren't taken off until they're approved."
              actions={
                <nav aria-label="Year" className="flex gap-3 text-sm">
                  {year > thisYear - 5 ? (
                    <Link className="underline" href={`/w/${slug}/leave/balances?year=${year - 1}`}>
                      {year - 1}
                    </Link>
                  ) : null}
                  {year < thisYear + 1 ? (
                    <Link className="underline" href={`/w/${slug}/leave/balances?year=${year + 1}`}>
                      {year + 1}
                    </Link>
                  ) : null}
                </nav>
              }
            />
            {people.length && tracked.length ? (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left">
                    <tr>
                      <th scope="col" className="p-3">
                        Staff member
                      </th>
                      {tracked.map((t) => (
                        <th key={t.id} scope="col" className="p-3">
                          {t.name}
                        </th>
                      ))}
                      {canManage ? (
                        <th scope="col" className="p-3">
                          <span className="sr-only">Change</span>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((s) => (
                      <tr key={s.id} className="border-t">
                        <th scope="row" className="p-3 text-left font-medium">
                          {s.full_name}
                        </th>
                        {tracked.map((t) => {
                          const b = cell(s.id, t.id);
                          return (
                            <td key={t.id} className="p-3">
                              {b ? (
                                <>
                                  <strong>{b.balance}</strong>
                                  <span className="text-muted-foreground">
                                    {" "}
                                    of {b.granted + b.carried + b.adjusted}
                                    {b.pending ? ` (${b.pending} waiting)` : ""}
                                  </span>
                                </>
                              ) : (
                                "–"
                              )}
                            </td>
                          );
                        })}
                        {canManage ? (
                          <td className="p-3 text-right">
                            {s.member_id !== ctx.memberId ? (
                              <AdjustBalanceDialog
                                slug={slug}
                                year={year}
                                employee={{ id: s.id, name: s.full_name }}
                                types={tracked.map((t) => ({ id: t.id, name: t.name }))}
                              />
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<UsersIcon />}
                title="No balances to show"
                description="Balances appear for active staff once there's a type of leave with a set number of days each year."
              />
            )}
          </>
        );
      }}
    </TenantPage>
  );
}
