import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { starterForm } from "@/lib/copy/forms";
import { FormBuilder } from "@/modules/forms/components/form-builder";

export const metadata: Metadata = { title: "New form" };

export default function NewFormPage(props: PageProps<"/w/[slug]/forms/library/new">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        if (!hasFeature(ctx, "advanced_onboarding")) {
          return (
            <UpgradePrompt
              prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
              canManage={can(ctx, "subscription.manage")}
            />
          );
        }
        const starter = typeof sp.starter === "string" ? starterForm(sp.starter) : undefined;
        return (
          <div className="mx-auto grid max-w-3xl">
            <PageHeader
              title={starter?.name ?? "New form"}
              description={
                starter
                  ? "A copy of the starter form. Change anything you like, then save it."
                  : "Add the questions you want staff to answer."
              }
            />
            <FormBuilder
              slug={slug}
              cancelHref={`/w/${slug}/forms/library`}
              form={{
                name: starter?.name ?? "",
                description: starter?.description ?? null,
                isPrivate: starter?.isPrivate ?? true,
                starterKey: starter?.key ?? null,
                fields:
                  starter?.fields.map((f) => ({
                    label: f.label,
                    help: f.help ?? "",
                    type: f.type,
                    required: f.required ?? false,
                    options: f.options ?? [],
                    mapsTo: f.mapsTo ?? null,
                  })) ?? [],
              }}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
