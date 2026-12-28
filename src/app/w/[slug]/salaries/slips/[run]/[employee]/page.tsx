import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TenantPage } from "@/components/shell/tenant-page";
import { Badge } from "@/components/ui/display";
import { formatDate } from "@/lib/dates";
import { PAYMENT_METHOD } from "@/lib/copy/salaries";
import {
  formatNaira,
  monthLabel,
  payments,
  runById,
  runLines,
  runStaff,
} from "@/modules/salaries/server/queries";
import { RunStatus } from "@/modules/salaries/components/display";
import { PrintButton } from "@/modules/salaries/components/print-button";

export const metadata: Metadata = { title: "Salary slip" };

const UUID = /^[0-9a-f-]{36}$/i;

export default function SalarySlipPage(
  props: PageProps<"/w/[slug]/salaries/slips/[run]/[employee]">,
) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const { run: runId, employee } = await props.params;
        if (!UUID.test(runId) || !UUID.test(employee)) notFound();
        // Row security decides: the staff member (approved months, Starter and above) or salary access.
        const run = await runById(runId);
        const [person] = run ? await runStaff([run.id], employee) : [];
        if (!run || !person) notFound();
        const [lines, paid] = await Promise.all([
          runLines(run.id, employee),
          payments(ctx, { runIds: [run.id], employeeId: employee }),
        ]);
        const earnings = lines.filter((l) => l.kind === "earning");
        const deductions = lines.filter((l) => l.kind === "deduction");
        const pay = paid[0];
        const entered = lines.some((l) => l.statutory);
        const section = (title: string, list: typeof lines, total: number) => (
          <section className="grid gap-2">
            <h2 className="font-heading font-bold">{title}</h2>
            <table className="w-full text-sm">
              <tbody>
                {list.map((l, i) => (
                  <tr key={i} className="border-b align-top last:border-0">
                    <td className="py-2">
                      {l.label}
                      <span className="text-muted-foreground block text-xs">{l.explanation}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatNaira(l.amount_kobo)}</td>
                  </tr>
                ))}
                {!list.length ? (
                  <tr>
                    <td className="text-muted-foreground py-2">None</td>
                    <td />
                  </tr>
                ) : null}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="pt-2">Total</td>
                  <td className="pt-2 text-right tabular-nums">{formatNaira(total)}</td>
                </tr>
              </tfoot>
            </table>
          </section>
        );
        return (
          <article className="bg-card mx-auto grid max-w-2xl gap-6 rounded-xl border p-6 print:border-0 print:p-0">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-muted-foreground text-sm">{ctx.company.name}</p>
                <h1 className="font-heading text-2xl font-bold">
                  Salary slip: {monthLabel(run.period)}
                </h1>
                <p className="mt-1">
                  <strong>{person.full_name}</strong>
                  {person.job_title ? `, ${person.job_title}` : ""}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                {run.status !== "locked" ? <RunStatus status={run.status} /> : null}
                <PrintButton />
              </div>
            </header>
            {section("Pay", earnings, person.gross_kobo)}
            {section("Deductions", deductions, person.deductions_kobo)}
            <div className="bg-muted/50 flex items-center justify-between rounded-lg p-4">
              <span className="font-heading text-lg font-bold">Take-home pay</span>
              <span className="font-heading text-2xl font-bold tabular-nums">
                {formatNaira(person.net_kobo)}
              </span>
            </div>
            <p className="text-sm">
              {pay ? (
                <>
                  <Badge variant="success">Paid</Badge> Recorded as paid on{" "}
                  {formatDate(pay.paid_on)} by {PAYMENT_METHOD[pay.method]?.toLowerCase()}
                  {pay.reference ? ` (reference ${pay.reference})` : ""}.
                </>
              ) : run.status === "locked" ? (
                "Not recorded as paid yet."
              ) : (
                "These salaries haven't been approved yet."
              )}
            </p>
            {entered ? (
              <p className="text-muted-foreground text-xs">
                PAYE, pension and NHF amounts are entered by {ctx.company.name}; WOHKAH doesn&apos;t
                calculate them.
              </p>
            ) : null}
          </article>
        );
      }}
    </TenantPage>
  );
}
