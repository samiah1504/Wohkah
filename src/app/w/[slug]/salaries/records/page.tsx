import type { Metadata } from "next";
import { UsersIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { Alert, EmptyState } from "@/components/ui/display";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/permissions";
import { todayIn } from "@/lib/dates";
import { SALARY_COPY } from "@/lib/copy/salaries";
import {
  monthLabel,
  monthStart,
  salariesFor,
  salaryItems,
  salaryTotals,
  staffList,
} from "@/modules/salaries/server/queries";
import { SetSalaryDialog } from "@/modules/salaries/components/forms";
import { Money, TotalsCards } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.recordsTitle };

export default function SalaryRecordsPage(props: PageProps<"/w/[slug]/salaries/records">) {
  return (
    <TenantPage params={props.params} anyOf={["salaries.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const month = monthStart(todayIn(ctx.company.timezone));
        const [staff, items, salaries] = await Promise.all([
          staffList(ctx),
          salaryItems(ctx, { includeArchived: true }),
          salariesFor(ctx, month),
        ]);
        const canManage = can(ctx, "salaries.manage");
        const allItems = items;
        const activeItems = items.filter((i) => !i.archived_at);
        let bill = 0;
        let net = 0;
        const rows = staff.map((s) => {
          const sal = salaries.get(s.id);
          const totals = sal ? salaryTotals(sal.lines, allItems) : null;
          if (totals) {
            bill += totals.gross;
            net += totals.net;
          }
          return { s, sal, totals };
        });
        const withSalary = rows.filter((r) => r.totals).length;
        return (
          <>
            <PageHeader
              title={SALARY_COPY.recordsTitle}
              description="Each staff member's monthly salary: what they're paid and what's deducted."
            />
            <div className="grid gap-6">
              <TotalsCards
                items={[
                  {
                    label: `Monthly salary bill (${monthLabel(month)})`,
                    kobo: bill,
                    hint: "Before deductions",
                  },
                  { label: "Take-home pay", kobo: net, hint: "After deductions" },
                  { label: "Staff with a salary", value: `${withSalary} of ${staff.length}` },
                ]}
              />
              <Alert>{SALARY_COPY.taxNote}</Alert>
              {staff.length ? (
                <div className="overflow-x-auto rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff member</TableHead>
                        <TableHead className="text-right">Pay</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Take-home</TableHead>
                        <TableHead>
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map(({ s, sal, totals }) => (
                        <TableRow key={s.id}>
                          <TableCell>
                            <span className="font-medium">{s.full_name}</span>
                            {s.job_title ? (
                              <span className="text-muted-foreground block text-xs">
                                {s.job_title}
                              </span>
                            ) : null}
                          </TableCell>
                          {totals ? (
                            <>
                              <TableCell className="text-right">
                                <Money kobo={totals.gross} />
                              </TableCell>
                              <TableCell className="text-right">
                                <Money kobo={totals.deductions} />
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                <Money kobo={totals.net} />
                              </TableCell>
                            </>
                          ) : (
                            <TableCell colSpan={3} className="text-muted-foreground text-right">
                              No salary set
                            </TableCell>
                          )}
                          <TableCell className="text-right">
                            {canManage && s.member_id !== ctx.memberId ? (
                              <SetSalaryDialog
                                slug={slug}
                                month={month}
                                employee={{ id: s.id, name: s.full_name }}
                                items={activeItems}
                                current={
                                  sal
                                    ? new Map(sal.lines.map((l) => [l.item_id, l.amount_kobo]))
                                    : undefined
                                }
                              />
                            ) : null}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  icon={<UsersIcon />}
                  title="No staff yet"
                  description="Add your staff first, then set their salaries here."
                />
              )}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
