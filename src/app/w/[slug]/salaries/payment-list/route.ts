import { NextResponse } from "next/server";
import { csvCell } from "@/lib/csv";
import { getTenant } from "@/lib/tenancy";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { paymentList, runById } from "@/modules/salaries/server/queries";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Names, bank details and amounts for an approved month, for paying from the
 * business's own bank app. WOHKAH doesn't send money. Needs salaries.manage.
 */
export async function GET(request: Request, ctx: RouteContext<"/w/[slug]/salaries/payment-list">) {
  const { slug } = await ctx.params;
  const tenant = await getTenant(slug);
  const id = new URL(request.url).searchParams.get("run") ?? "";
  if (
    !tenant ||
    !can(tenant, "salaries.manage") ||
    !hasFeature(tenant, "full_salaries") ||
    !UUID.test(id)
  ) {
    return new NextResponse("Not found", { status: 404 });
  }
  const run = await runById(id);
  const result = run ? await paymentList(run.id) : null;
  if (!run || !result || "error" in result) return new NextResponse("Not found", { status: 404 });
  const rows = [
    [
      "Staff member",
      "Bank",
      "Account number",
      "Account name",
      "Amount (NGN)",
      "Already recorded as paid",
    ],
    ...result.rows!.map((r) => [
      r.full_name,
      r.bank_name ?? "",
      r.bank_account_number ?? "",
      r.bank_account_name ?? "",
      (Math.max(r.net_kobo, 0) / 100).toFixed(2),
      r.paid ? "Yes" : "No",
    ]),
  ];
  const body = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new NextResponse("\ufeff" + body + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="payment-list-${tenant.company.slug}-${run.period.slice(0, 7)}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
