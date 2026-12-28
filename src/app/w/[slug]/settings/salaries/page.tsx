import type { Metadata } from "next";
import { TenantPage } from "@/components/shell/tenant-page";
import { ActionButton } from "@/components/action-forms";
import { Badge } from "@/components/ui/display";
import { hasFeature } from "@/lib/entitlements";
import { SALARY_COPY } from "@/lib/copy/salaries";
import { salaryItems, salarySettings } from "@/modules/salaries/server/queries";
import { setSalaryItemArchived } from "@/modules/salaries/server/actions";
import { SalaryItemDialog } from "@/modules/salaries/components/forms";
import { SalarySettingsForm } from "@/modules/salaries/components/settings";

export const metadata: Metadata = { title: SALARY_COPY.settingsTitle };

export default function SalarySettingsPage(props: PageProps<"/w/[slug]/settings/salaries">) {
  return (
    <TenantPage params={props.params} anyOf={["salaries.manage"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const [items, settings] = await Promise.all([
          salaryItems(ctx, { includeArchived: true }),
          salarySettings(ctx),
        ]);
        const group = (kind: "earning" | "deduction") => items.filter((i) => i.kind === kind);
        return (
          <div className="grid max-w-2xl gap-10">
            <section className="grid gap-4">
              <div className="grid gap-1">
                <h2 className="font-heading text-xl font-bold">Pay items</h2>
                <p className="text-muted-foreground text-sm">
                  The amounts that make up a salary. {SALARY_COPY.taxNote}
                </p>
              </div>
              <div>
                <SalaryItemDialog slug={slug} />
              </div>
              {(["earning", "deduction"] as const).map((kind) => (
                <div key={kind} className="grid gap-2">
                  <h3 className="text-sm font-semibold">
                    {kind === "earning" ? "Paid to staff" : "Deducted from salary"}
                  </h3>
                  <ul className="grid gap-2">
                    {group(kind).map((i) => (
                      <li
                        key={i.id}
                        className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                      >
                        <span className="grow">
                          <strong>{i.name}</strong>{" "}
                          {i.archived_at ? <Badge variant="neutral">Archived</Badge> : null}
                          {i.statutory ? (
                            <span className="text-muted-foreground block text-xs">
                              Amount entered by you for each person
                            </span>
                          ) : null}
                        </span>
                        {!i.archived_at ? (
                          <SalaryItemDialog slug={slug} item={{ id: i.id, name: i.name }} />
                        ) : null}
                        <ActionButton
                          action={setSalaryItemArchived}
                          hidden={{ slug, id: i.id, archive: i.archived_at ? "false" : "true" }}
                          variant="ghost"
                          confirm={
                            i.archived_at
                              ? undefined
                              : "Archive this pay item? It can't be used in new salaries. Approved salaries keep it."
                          }
                        >
                          {i.archived_at ? "Restore" : "Archive"}
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
            <section className="grid gap-4">
              <h2 className="font-heading text-xl font-bold">{SALARY_COPY.settingsTitle}</h2>
              <SalarySettingsForm
                slug={slug}
                payDay={settings.payDay}
                advanced={hasFeature(ctx, "advanced_salaries")}
                requireSecondApproval={settings.requireSecondApproval}
                deductUnpaidLeave={settings.deductUnpaidLeave}
                latenessNaira={
                  settings.latenessDeductionKobo
                    ? (settings.latenessDeductionKobo / 100).toFixed(2)
                    : "0"
                }
              />
            </section>
          </div>
        );
      }}
    </TenantPage>
  );
}
