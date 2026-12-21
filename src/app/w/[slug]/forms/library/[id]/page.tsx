import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { getForm } from "@/modules/forms/server/queries";
import { FormBuilder } from "@/modules/forms/components/form-builder";

export const metadata: Metadata = { title: "Edit form" };

export default function EditFormPage(props: PageProps<"/w/[slug]/forms/library/[id]">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const { id } = await props.params;
        const slug = ctx.company.slug;
        const form = await getForm(ctx, id);
        if (!form) notFound();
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
              title={form.name}
              description="Changes apply to forms you send from now on. Forms already sent keep the questions they were sent with."
            />
            <FormBuilder
              slug={slug}
              cancelHref={`/w/${slug}/forms/library`}
              form={{
                id: form.id,
                name: form.name,
                description: form.description,
                isPrivate: form.is_private,
                starterKey: form.starter_key,
                fields: form.fields.map((f) => ({
                  label: f.label,
                  help: f.help ?? "",
                  type: f.type,
                  required: f.required,
                  options: f.options,
                  mapsTo: f.maps_to,
                })),
              }}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
