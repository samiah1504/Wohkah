import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { FORMS_COPY } from "@/lib/copy/forms";
import { cn } from "@/lib/utils";
import { listAssignments, listForms, staffForForms } from "@/modules/forms/server/queries";
import { AssignFormDialog } from "@/modules/forms/components/form-actions";
import { AssignmentList } from "@/modules/forms/components/answers";
import { FormsNav } from "@/modules/forms/components/nav";

export const metadata: Metadata = { title: FORMS_COPY.title };

const FILTERS = [
  ["review", "To review"],
  ["waiting", "Waiting for staff"],
  ["done", "Finished"],
] as const;
type Filter = (typeof FILTERS)[number][0];

export default function FormsPage(props: PageProps<"/w/[slug]/forms">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.view"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        const base = `/w/${slug}/forms`;
        const filter: Filter = FILTERS.some(([f]) => f === sp.show)
          ? (sp.show as Filter)
          : "review";
        const featureOn = hasFeature(ctx, "advanced_onboarding");
        const canManage = can(ctx, "staff.manage");
        const [rows, forms, staff] = await Promise.all([
          listAssignments(ctx, filter),
          canManage ? listForms(ctx) : Promise.resolve([]),
          canManage && featureOn ? staffForForms(ctx) : Promise.resolve([]),
        ]);
        const sendable = forms.filter((f) => f.fieldCount > 0);
        return (
          <>
            <PageHeader
              title={FORMS_COPY.title}
              description={FORMS_COPY.description}
              actions={
                canManage && featureOn && sendable.length && staff.length ? (
                  <AssignFormDialog slug={slug} forms={sendable} staff={staff} />
                ) : null
              }
            />
            <FormsNav slug={slug} current="sent" showLibrary={canManage} />
            <div className="grid gap-6">
              {!featureOn ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : null}
              {canManage && featureOn && forms.length === 0 ? (
                <p className="bg-sand/60 text-walnut rounded-lg px-4 py-3 text-sm">
                  You haven&apos;t made any forms yet.{" "}
                  <Link href={`${base}/library`} className="font-semibold underline">
                    Start from a starter form
                  </Link>
                </p>
              ) : null}
              <nav aria-label="Filter sent forms" className="flex flex-wrap gap-2">
                {FILTERS.map(([key, label]) => (
                  <Link
                    key={key}
                    href={key === "review" ? base : `${base}?show=${key}`}
                    aria-current={filter === key ? "page" : undefined}
                    className={cn(
                      "rounded-full border px-3 py-1 text-sm font-semibold",
                      filter === key
                        ? "border-walnut bg-walnut text-white"
                        : "bg-surface text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <AssignmentList
                rows={rows}
                hrefFor={(r) => `${base}/sent/${r.id}`}
                empty={
                  filter === "review"
                    ? {
                        title: "Nothing to review",
                        description: "Answers your staff send in appear here.",
                      }
                    : filter === "waiting"
                      ? { title: "No forms waiting for staff" }
                      : { title: "No finished forms yet" }
                }
              />
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
