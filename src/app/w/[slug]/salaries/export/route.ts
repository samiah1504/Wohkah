import { NextResponse } from "next/server";
import { csvCell } from "@/lib/csv";
import { getTenant } from "@/lib/tenancy";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { runById, runLines, runStaff } from "@/modules/salaries/server/queries";

const UUID = /^[0-9a-f-]{36}$/i;

/** CSV of an approved month's salaries, line by line (Starter plan and above). */
export async function GET(request: Request, ctx: RouteContext<"/w/[slug]/salaries/export">) {
  const { slug } = await ctx.params;
  const tenant = await getTenant(slug);
  const id = new URL(request.url).searchParams.get("run") ?? "";
  if (
    !tenant ||
    !can(tenant, "salaries.view") ||
    !hasFeature(tenant, "full_salaries") ||
    !UUID.test(id)
  ) {
    return new NextResponse("Not found", { status: 404 });
  }
  const run = await runById(id);
  if (!run || run.status !== "locked") return new NextResponse("Not found", { status: 404 });
  const [staff, lines] = await Promise.all([runStaff([run.id]), runLines(run.id)]);
  const naira = (kobo: number) => (kobo / 100).toFixed(2);
  const rows: string[][] = [
    ["Staff member", "Job title", "Type", "Item", "Amount (NGN)", "How it was worked out"],
  ];
  for (const s of staff) {
    for (const l of lines.filter((x) => x.employee_id === s.employee_id)) {
      rows.push([
        s.full_name,
        s.job_title ?? "",
        l.kind === "earning" ? "Pay" : "Deduction",
        l.label,
        naira(l.amount_kobo),
        l.explanation,
      ]);
    }
    rows.push([s.full_name, s.job_title ?? "", "Take-home pay", "", naira(s.net_kobo), ""]);
  }
  const body = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new NextResponse("\ufeff" + body + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="salaries-${tenant.company.slug}-${run.period.slice(0, 7)}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
