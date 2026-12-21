import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { getSetupTemplate } from "@/modules/staff-setup/server/queries";
import { SetupTemplateEditor } from "@/modules/staff-setup/components/template-editor";
import { listForms } from "@/modules/forms/server/queries";

export const metadata: Metadata = { title: "Edit checklist" };

export default function EditSetupTemplatePage(
  props: PageProps<"/w/[slug]/new-staff/templates/[id]">,
) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const { id } = await props.params;
        const slug = ctx.company.slug;
        const template = await getSetupTemplate(ctx, id);
        if (!template) notFound();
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
              title={template.name}
              description="Changes apply to setups you start from now on. Setups already in progress keep their own copy."
            />
            <SetupTemplateEditor
              slug={slug}
              forms={(await listForms(ctx)).filter((f) => f.fieldCount > 0)}
              cancelHref={`/w/${slug}/new-staff/templates`}
              template={{
                id: template.id,
                name: template.name,
                description: template.description,
                items: template.items.map((i) => ({
                  title: i.title,
                  details: i.details ?? "",
                  owner: i.owner,
                  kind: i.kind,
                  dueOffsetDays: i.due_offset_days,
                  documentCategory: i.document_category,
                  formId: i.form_id,
                  required: i.required,
                })),
              }}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
