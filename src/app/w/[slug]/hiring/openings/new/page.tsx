import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { branchOptions } from "@/modules/recruitment/server/queries";
import { OpeningForm } from "@/modules/recruitment/components/opening-form";

export const metadata: Metadata = { title: "New job opening" };

export default function NewOpeningPage(props: PageProps<"/w/[slug]/hiring/openings/new">) {
  return (
    <TenantPage params={props.params} anyOf={["recruitment.manage"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        if (!hasFeature(ctx, "recruitment")) {
          return (
            <UpgradePrompt
              prompt={featurePrompt(slug, ctx.plan.code, "recruitment")}
              canManage={can(ctx, "subscription.manage")}
            />
          );
        }
        return (
          <div className="mx-auto grid max-w-3xl">
            <PageHeader
              title="New job opening"
              description="Saved as a draft. When you're ready, start taking applications and share the link."
            />
            <OpeningForm
              slug={slug}
              cancelHref={`/w/${slug}/hiring`}
              branches={await branchOptions(ctx)}
              opening={{
                title: "",
                branchId: null,
                employmentType: "full_time",
                location: null,
                salaryText: null,
                closingDate: null,
                description: "",
                askCoverLetter: true,
              }}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
