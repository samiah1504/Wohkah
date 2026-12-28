import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon, ReceiptTextIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { ActionButton } from "@/components/action-forms";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardContent, EmptyState } from "@/components/ui/display";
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
import { formatDate, todayIn } from "@/lib/dates";
import { PAYMENT_METHOD, SALARY_COPY } from "@/lib/copy/salaries";
import {
  addMonths,
  branches as branchList,
  monthLabel,
  monthStart,
  payments,
  runStaff,
  runsFor,
  salarySettings,
} from "@/modules/salaries/server/queries";
import { PrepareRunForm } from "@/modules/salaries/components/settings";
import {
  approveRun,
  deleteRun,
  recalculateRun,
  returnRun,
} from "@/modules/salaries/server/actions";
import { RecordPaymentDialog, VoidPaymentDialog } from "@/modules/salaries/components/forms";
import { MonthLinks, Money, RunStatus, TotalsCards } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.monthTitle };

export default function SalaryMonthPage(props: PageProps<"/w/[slug]/salaries/month">) {
  return (
    <TenantPage params={props.params} anyOf={["salaries.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const sp = await props.searchParams;
        const today = todayIn(ctx.company.timezone);
        const current = monthStart(today);
        const latest = addMonths(current, 1);
        const asked =
          typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month)
            ? `${sp.month}-01`
            : current;
        const period = asked > latest ? latest : asked;
        const [runs, branches, settings] = await Promise.all([
          runsFor(ctx, { period }),
          branchList(ctx),
          salarySettings(ctx),
        ]);
        const [staff, paid] = await Promise.all([
          runStaff(runs.map((r) => r.id)),
          payments(ctx, { runIds: runs.map((r) => r.id) }),
        ]);
        const canManage = can(ctx, "salaries.manage");
        const canApprove = can(ctx, "salaries.approve");
        const full = hasFeature(ctx, "full_salaries");
        const byBranch = hasFeature(ctx, "advanced_salaries");
        const branchName = new Map(branches.map((b) => [b.id, b.name]));
        const paidOf = new Map(paid.map((p) => [`${p.run_id}:${p.employee_id}`, p]));
        const wholeRun = runs.find((r) => r.branch_id === null);
        const freeBranches = branches.filter((b) => !runs.some((r) => r.branch_id === b.id));
        const canPrepare =
          canManage && !wholeRun && (runs.length === 0 || (byBranch && freeBranches.length > 0));
        const totals = runs.reduce(
          (t, r) => ({ gross: t.gross + r.gross_kobo, net: t.net + r.net_kobo }),
          { gross: 0, net: 0 },
        );
        const paidCount = paid.length;
        const staffCount = staff.length;
        const paidTotal = paid.reduce((n, p) => n + p.amount_kobo, 0);

        return (
          <>
            <PageHeader
              title={`Salaries for ${monthLabel(period)}`}
              description="Prepare the month's salaries, check them, approve them, then record each payment as you make it."
              actions={
                <MonthLinks
                  href={(p) => `/w/${slug}/salaries/month?month=${p.slice(0, 7)}`}
                  prev={addMonths(period, -1)}
                  prevLabel={monthLabel(addMonths(period, -1))}
                  next={period < latest ? addMonths(period, 1) : null}
                  nextLabel={period < latest ? monthLabel(addMonths(period, 1)) : null}
                />
              }
            />
            <div className="grid gap-6">
              {runs.length ? (
                <TotalsCards
                  items={[
                    { label: "Total salary bill", kobo: totals.gross, hint: "Before deductions" },
                    { label: "Take-home pay", kobo: totals.net },
                    {
                      label: "Paid",
                      value: `${paidCount} of ${staffCount}`,
                      hint: `${(paidTotal / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN" })} recorded`,
                    },
                    {
                      label: "Still to pay",
                      value: String(staffCount - paidCount),
                      hint: settings.payDay
                        ? `Pay day: the ${ordinal(settings.payDay)}`
                        : undefined,
                    },
                  ]}
                />
              ) : null}

              {canPrepare ? (
                <Card>
                  <CardContent className="grid gap-3 p-5">
                    <p className="text-sm">
                      {runs.length
                        ? "Prepare salaries for another branch."
                        : `Work out everyone's salary for ${monthLabel(period)} from their salaries${full ? ", bonuses, deductions and advances" : ""}. Nothing is final until it's approved.`}
                    </p>
                    <PrepareRunForm
                      slug={slug}
                      period={period}
                      wholeBusiness={runs.length === 0}
                      branches={byBranch && branches.length > 1 ? freeBranches : []}
                    />
                  </CardContent>
                </Card>
              ) : null}

              {!runs.length && !canPrepare ? (
                <EmptyState
                  icon={<ReceiptTextIcon />}
                  title={`No salaries for ${monthLabel(period)} yet`}
                  description="Someone with salary access prepares them."
                />
              ) : null}

              {runs.map((run) => {
                const people = staff.filter((s) => s.run_id === run.id);
                const locked = run.status === "locked";
                return (
                  <section
                    key={run.id}
                    aria-label={run.branch_id ? branchName.get(run.branch_id) : "Whole business"}
                    className="grid gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="font-heading text-lg font-bold">
                        {run.branch_id
                          ? `${branchName.get(run.branch_id) ?? "Branch"} branch`
                          : "Whole business"}
                      </h2>
                      <RunStatus status={run.status} />
                      <span className="text-muted-foreground text-sm">
                        {run.staff_count} staff · <Money kobo={run.net_kobo} /> take-home
                      </span>
                    </div>
                    {run.status === "draft" ? (
                      <Alert>
                        Check each person&apos;s salary below. Changed a salary, bonus or deduction?
                        Recalculate. When everything is right, approve: the salaries are then locked
                        and can&apos;t change.
                      </Alert>
                    ) : null}
                    {run.status === "awaiting_second_approval" ? (
                      <Alert variant="info">
                        Approved once. A different person with approval access gives the second
                        approval.
                      </Alert>
                    ) : null}
                    {locked ? (
                      <p className="text-muted-foreground text-sm">{SALARY_COPY.paymentNote}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      {run.status === "draft" && canManage ? (
                        <ActionButton action={recalculateRun} hidden={{ slug, id: run.id }}>
                          Recalculate
                        </ActionButton>
                      ) : null}
                      {!locked && canApprove ? (
                        <ActionButton
                          action={approveRun}
                          hidden={{ slug, id: run.id }}
                          variant="default"
                          confirm={
                            run.status === "draft" && !(byBranch && settings.requireSecondApproval)
                              ? `Approve and lock ${run.staff_count} salaries for ${monthLabel(run.period)}? They can't be changed afterwards.`
                              : undefined
                          }
                        >
                          {run.status === "awaiting_second_approval"
                            ? "Give second approval"
                            : "Approve salaries"}
                        </ActionButton>
                      ) : null}
                      {run.status === "awaiting_second_approval" && canApprove ? (
                        <ActionButton
                          action={returnRun}
                          hidden={{ slug, id: run.id }}
                          variant="ghost"
                        >
                          Send back
                        </ActionButton>
                      ) : null}
                      {!locked && canManage ? (
                        <ActionButton
                          action={deleteRun}
                          hidden={{ slug, id: run.id }}
                          variant="ghost"
                          confirm="Remove these prepared salaries? You can prepare the month again."
                        >
                          Remove
                        </ActionButton>
                      ) : null}
                      {locked && full ? (
                        <>
                          <Button asChild variant="outline" size="sm">
                            <a href={`/w/${slug}/salaries/export?run=${run.id}`}>
                              <DownloadIcon /> Download salaries
                            </a>
                          </Button>
                          {canManage ? (
                            <Button asChild variant="outline" size="sm">
                              <a href={`/w/${slug}/salaries/payment-list?run=${run.id}`}>
                                <DownloadIcon /> Payment list for your bank
                              </a>
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                    {people.length ? (
                      <div className="overflow-x-auto rounded-xl border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Staff member</TableHead>
                              <TableHead className="text-right">Pay</TableHead>
                              <TableHead className="text-right">Deductions</TableHead>
                              <TableHead className="text-right">Take-home</TableHead>
                              <TableHead>
                                {locked ? "Payment" : <span className="sr-only">Details</span>}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {people.map((p) => {
                              const pay = paidOf.get(`${run.id}:${p.employee_id}`);
                              return (
                                <TableRow key={p.employee_id}>
                                  <TableCell>
                                    <Link
                                      className="font-medium underline-offset-2 hover:underline"
                                      href={`/w/${slug}/salaries/slips/${run.id}/${p.employee_id}`}
                                    >
                                      {p.full_name}
                                    </Link>
                                    {p.net_kobo < 0 ? (
                                      <Badge variant="warning" className="ml-2">
                                        Deductions more than pay
                                      </Badge>
                                    ) : null}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Money kobo={p.gross_kobo} />
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Money kobo={p.deductions_kobo} />
                                  </TableCell>
                                  <TableCell className="text-right font-semibold">
                                    <Money kobo={p.net_kobo} />
                                  </TableCell>
                                  <TableCell>
                                    {locked ? (
                                      pay ? (
                                        <span className="flex flex-wrap items-center gap-2 text-sm">
                                          <Badge variant="success">Paid</Badge>
                                          {formatDate(pay.paid_on)},{" "}
                                          {PAYMENT_METHOD[pay.method]?.toLowerCase()}
                                          {canManage ? (
                                            <VoidPaymentDialog
                                              slug={slug}
                                              id={pay.id}
                                              name={p.full_name}
                                            />
                                          ) : null}
                                        </span>
                                      ) : canManage ? (
                                        <RecordPaymentDialog
                                          slug={slug}
                                          runId={run.id}
                                          employee={{ id: p.employee_id, name: p.full_name }}
                                          net={p.net_kobo}
                                          today={today}
                                        />
                                      ) : (
                                        <Badge variant="outline">Not paid yet</Badge>
                                      )
                                    ) : (
                                      <Link
                                        className="text-sm underline"
                                        href={`/w/${slug}/salaries/slips/${run.id}/${p.employee_id}`}
                                      >
                                        Details
                                      </Link>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <EmptyState
                        icon={<ReceiptTextIcon />}
                        title="Nobody to pay"
                        description="Nobody here has a salary for this month. Set salaries on Salary records, then recalculate."
                      />
                    )}
                  </section>
                );
              })}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}

function ordinal(n: number) {
  const s =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th");
  return `${n}${s}`;
}
