import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { starterSetup } from "@/lib/copy/setup";
import { SetupTemplateEditor } from "@/modules/staff-setup/components/template-editor";
import { listForms } from "@/modules/forms/server/queries";

export const metadata: Metadata = { title: "New checklist" };

export default function NewSetupTemplatePage(
  props: PageProps<"/w/[slug]/new-staff/templates/new">,
) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        const starter = typeof sp.starter === "string" ? starterSetup(sp.starter) : undefined;
        if (!hasFeature(ctx, "advanced_onboarding")) {
          return (
            <UpgradePrompt
              prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
              canManage={can(ctx, "subscription.manage")}
            />
          );
        }
        return (
          <div className="mx-auto grid max-w-3xl">
            <PageHeader
              title={starter ? starter.name : "New checklist"}
              description={
                starter
                  ? "A copy of the starter checklist. Change anything you like, then save it."
                  : "The steps every new staff member goes through. You can change each person's copy later."
              }
            />
            <SetupTemplateEditor
              slug={slug}
              forms={(await listForms(ctx)).filter((f) => f.fieldCount > 0)}
              cancelHref={`/w/${slug}/new-staff/templates`}
              template={{
                name: starter?.name ?? "",
                description: starter?.description ?? null,
                items:
                  starter?.items.map((i) => ({
                    title: i.title,
                    details: i.details ?? "",
                    owner: i.owner,
                    kind: i.kind,
                    dueOffsetDays: i.dueOffsetDays,
                    documentCategory: i.documentCategory ?? null,
                    formId: null,
                    required: i.required ?? true,
                  })) ?? [],
              }}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
