import type { Metadata } from "next";
import { BanknoteIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/display";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/dates";
import { PAYMENT_METHOD, SALARY_COPY } from "@/lib/copy/salaries";
import {
  monthLabel,
  myEmployeeId,
  payments,
  runStaff,
  runsFor,
} from "@/modules/salaries/server/queries";
import { VoidPaymentDialog } from "@/modules/salaries/components/forms";
import { Money } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.paymentsTitle };

export default function SalaryPaymentsPage(props: PageProps<"/w/[slug]/salaries/payments">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const manager = can(ctx, "salaries.view");
        const canManage = can(ctx, "salaries.manage");
        const me = manager ? null : await myEmployeeId(ctx);
        const list = await payments(ctx, { employeeId: me ?? undefined, includeVoided: manager });
        const runIds = [...new Set(list.map((p) => p.run_id))];
        const [runs, staff] = await Promise.all([
          manager ? runsFor(ctx, { limit: 60 }) : Promise.resolve([]),
          manager ? runStaff(runIds) : Promise.resolve([]),
        ]);
        const period = new Map(runs.map((r) => [r.id, r.period]));
        const name = new Map(staff.map((s) => [`${s.run_id}:${s.employee_id}`, s.full_name]));
        return (
          <>
            <PageHeader
              title={manager ? SALARY_COPY.paymentsTitle : "Your salary payments"}
              description={
                manager
                  ? `Salary payments your business has recorded. ${SALARY_COPY.paymentNote}`
                  : "Salaries your business has recorded as paid to you."
              }
            />
            {list.length ? (
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date paid</TableHead>
                      {manager ? <TableHead>Staff member</TableHead> : null}
                      {manager ? <TableHead>Month</TableHead> : null}
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>How</TableHead>
                      {manager ? (
                        <TableHead>
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.map((p) => {
                      const who = name.get(`${p.run_id}:${p.employee_id}`) ?? "Staff member";
                      return (
                        <TableRow
                          key={p.id}
                          className={p.voided_at ? "text-muted-foreground line-through" : ""}
                        >
                          <TableCell>{formatDate(p.paid_on)}</TableCell>
                          {manager ? <TableCell>{who}</TableCell> : null}
                          {manager ? (
                            <TableCell>
                              {period.get(p.run_id) ? monthLabel(period.get(p.run_id)!) : ""}
                            </TableCell>
                          ) : null}
                          <TableCell className="text-right">
                            <Money kobo={p.amount_kobo} />
                          </TableCell>
                          <TableCell>
                            {PAYMENT_METHOD[p.method]}
                            {p.reference ? (
                              <span className="text-muted-foreground block text-xs">
                                {p.reference}
                              </span>
                            ) : null}
                            {p.voided_at ? (
                              <span className="block text-xs no-underline">
                                Removed: {p.void_reason}
                              </span>
                            ) : null}
                          </TableCell>
                          {manager ? (
                            <TableCell className="text-right">
                              {canManage && !p.voided_at ? (
                                <VoidPaymentDialog slug={slug} id={p.id} name={who} />
                              ) : null}
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState
                icon={<BanknoteIcon />}
                title="No payments recorded yet"
                description={
                  manager
                    ? "After a month's salaries are approved, record each payment from the monthly salaries page."
                    : "When your business records your salary as paid, it shows here."
                }
              />
            )}
          </>
        );
      }}
    </TenantPage>
  );
}
