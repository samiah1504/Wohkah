import type { Metadata } from "next";
import { BarChart3Icon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { EmptyState } from "@/components/ui/display";
import { NativeSelect } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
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
import { featurePrompt } from "@/lib/upgrade";
import { SALARY_COPY } from "@/lib/copy/salaries";
import {
  change,
  formatNaira,
  monthLabel,
  payments,
  runStaff,
  runsFor,
} from "@/modules/salaries/server/queries";
import { Money } from "@/modules/salaries/components/display";

export const metadata: Metadata = { title: SALARY_COPY.reportsTitle };

export default function SalaryReportsPage(props: PageProps<"/w/[slug]/salaries/reports">) {
  return (
    <TenantPage params={props.params} anyOf={["salaries.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const header = (
          <PageHeader
            title={SALARY_COPY.reportsTitle}
            description="Your salary bill month by month, from approved salaries."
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
        const runs = await runsFor(ctx, { locked: true, limit: 36 });
        const paid = await payments(ctx, { runIds: runs.map((r) => r.id) });
        // One row per month (branch runs added together).
        const months = new Map<
          string,
          { gross: number; deductions: number; net: number; staff: number; runIds: string[] }
        >();
        for (const r of runs) {
          const m = months.get(r.period) ?? {
            gross: 0,
            deductions: 0,
            net: 0,
            staff: 0,
            runIds: [],
          };
          m.gross += r.gross_kobo;
          m.deductions += r.deductions_kobo;
          m.net += r.net_kobo;
          m.staff += r.staff_count;
          m.runIds.push(r.id);
          months.set(r.period, m);
        }
        const periods = [...months.keys()].sort().reverse();
        const paidByMonth = (ids: string[]) => paid.filter((p) => ids.includes(p.run_id));

        const advanced = hasFeature(ctx, "advanced_salaries");
        const sp = await props.searchParams;
        const to = typeof sp.to === "string" && months.has(sp.to) ? sp.to : periods[0];
        const from = typeof sp.from === "string" && months.has(sp.from) ? sp.from : periods[1];
        const [staffTo, staffFrom] =
          advanced && to && from
            ? await Promise.all([
                runStaff(months.get(to)!.runIds),
                runStaff(months.get(from)!.runIds),
              ])
            : [[], []];
        const names = new Map([...staffFrom, ...staffTo].map((s) => [s.employee_id, s.full_name]));
        const people = [...names.keys()].sort((a, b) => names.get(a)!.localeCompare(names.get(b)!));
        const net = (list: typeof staffTo, id: string) =>
          list.find((s) => s.employee_id === id)?.net_kobo ?? 0;

        return (
          <>
            {header}
            {periods.length ? (
              <div className="grid gap-8">
                <div className="overflow-x-auto rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Month</TableHead>
                        <TableHead className="text-right">Staff</TableHead>
                        <TableHead className="text-right">Salary bill</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Take-home</TableHead>
                        <TableHead className="text-right">Paid</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {periods.map((p) => {
                        const m = months.get(p)!;
                        const pd = paidByMonth(m.runIds);
                        return (
                          <TableRow key={p}>
                            <TableCell className="font-medium">{monthLabel(p)}</TableCell>
                            <TableCell className="text-right">{m.staff}</TableCell>
                            <TableCell className="text-right">
                              <Money kobo={m.gross} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Money kobo={m.deductions} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Money kobo={m.net} />
                            </TableCell>
                            <TableCell className="text-right">
                              {pd.length} of {m.staff}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {advanced && periods.length > 1 ? (
                  <section aria-labelledby="compare" className="grid gap-3">
                    <h2 id="compare" className="font-heading text-lg font-bold">
                      Compare two months
                    </h2>
                    <form className="flex flex-wrap items-end gap-3" method="get">
                      {(["from", "to"] as const).map((k) => (
                        <label key={k} className="grid gap-1 text-sm">
                          {k === "from" ? "Earlier month" : "Later month"}
                          <NativeSelect name={k} defaultValue={k === "from" ? from : to}>
                            {periods.map((p) => (
                              <option key={p} value={p}>
                                {monthLabel(p)}
                              </option>
                            ))}
                          </NativeSelect>
                        </label>
                      ))}
                      <Button type="submit" variant="outline">
                        Compare
                      </Button>
                    </form>
                    <div className="overflow-x-auto rounded-xl border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Staff member</TableHead>
                            <TableHead className="text-right">{monthLabel(from!)}</TableHead>
                            <TableHead className="text-right">{monthLabel(to!)}</TableHead>
                            <TableHead className="text-right">Change</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {people.map((id) => {
                            const c = change(net(staffFrom, id), net(staffTo, id));
                            return (
                              <TableRow key={id}>
                                <TableCell>{names.get(id)}</TableCell>
                                <TableCell className="text-right">
                                  <Money kobo={net(staffFrom, id)} />
                                </TableCell>
                                <TableCell className="text-right">
                                  <Money kobo={net(staffTo, id)} />
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {c.diff === 0
                                    ? "No change"
                                    : `${c.diff > 0 ? "+" : ""}${formatNaira(c.diff)}${c.percent !== null ? ` (${c.percent > 0 ? "+" : ""}${c.percent}%)` : ""}`}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Take-home pay from approved salaries.
                    </p>
                  </section>
                ) : null}
              </div>
            ) : (
              <EmptyState
                icon={<BarChart3Icon />}
                title="No approved months yet"
                description="Reports appear once a month's salaries are approved."
              />
            )}
          </>
        );
      }}
    </TenantPage>
  );
}
