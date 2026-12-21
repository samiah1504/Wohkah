import type { Metadata } from "next";
import Link from "next/link";
import { ListChecksIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate, todayIn } from "@/lib/dates";
import { SETUP_COPY } from "@/lib/copy/setup";
import { cn } from "@/lib/utils";
import {
  listSetupTemplates,
  listSetups,
  staffWithoutOpenSetup,
} from "@/modules/staff-setup/server/queries";
import { StartSetupDialog } from "@/modules/staff-setup/components/setup-actions";
import { ProgressBar } from "@/modules/staff-setup/components/checklist";
import { SetupNav } from "@/modules/staff-setup/components/nav";

export const metadata: Metadata = { title: SETUP_COPY.title };

const FILTERS = [
  ["open", "In progress"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
] as const;
type Filter = (typeof FILTERS)[number][0];

export default function NewStaffPage(props: PageProps<"/w/[slug]/new-staff">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.view"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        const base = `/w/${slug}/new-staff`;
        const filter: Filter = FILTERS.some(([f]) => f === sp.show) ? (sp.show as Filter) : "open";
        const today = todayIn(ctx.company.timezone);
        const featureOn = hasFeature(ctx, "advanced_onboarding");
        const canManage = can(ctx, "staff.manage");
        const [setups, templates, available] = await Promise.all([
          listSetups(ctx, filter, today),
          canManage ? listSetupTemplates(ctx) : Promise.resolve([]),
          canManage && featureOn ? staffWithoutOpenSetup(ctx) : Promise.resolve([]),
        ]);
        return (
          <>
            <PageHeader
              title={SETUP_COPY.title}
              description={SETUP_COPY.description}
              actions={
                canManage && featureOn && available.length ? (
                  <StartSetupDialog
                    slug={slug}
                    staff={available}
                    templates={templates}
                    today={today}
                  />
                ) : null
              }
            />
            <SetupNav slug={slug} current="setups" showChecklists={canManage} />
            <div className="grid gap-6">
              {!featureOn ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : null}
              {canManage && featureOn && templates.length === 0 ? (
                <p className="bg-sand/60 text-walnut rounded-lg px-4 py-3 text-sm">
                  Tip: set up a checklist first, so every new staff member gets the same steps.{" "}
                  <Link href={`${base}/templates`} className="font-semibold underline">
                    Choose a starter checklist
                  </Link>
                </p>
              ) : null}

              <nav aria-label="Filter setups" className="flex flex-wrap gap-2">
                {FILTERS.map(([key, label]) => (
                  <Link
                    key={key}
                    href={key === "open" ? base : `${base}?show=${key}`}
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

              {setups.length === 0 ? (
                <EmptyState
                  icon={<ListChecksIcon />}
                  title={
                    filter === "open"
                      ? "No setups in progress"
                      : filter === "completed"
                        ? "No completed setups yet"
                        : "No cancelled setups"
                  }
                  description={
                    filter === "open"
                      ? "When someone new joins, start a setup to track their documents, contract and first-week tasks."
                      : undefined
                  }
                />
              ) : (
                <ul className="bg-surface divide-y overflow-hidden rounded-xl border">
                  {setups.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`/w/${slug}/staff/${s.employee.id}?tab=setup`}
                        className="hover:bg-subtle/60 grid gap-3 px-5 py-4 sm:grid-cols-[1fr_14rem] sm:items-center"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">
                            {s.employee.full_name}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {s.employee.job_title ? `${s.employee.job_title} · ` : ""}
                            {s.title} · first day {formatDate(s.start_date)}
                          </span>
                          {s.status === "in_progress" && (s.waitingForReview || s.overdue) ? (
                            <span className="mt-1.5 flex flex-wrap gap-1.5">
                              {s.waitingForReview ? (
                                <Badge variant="warning">{s.waitingForReview} to review</Badge>
                              ) : null}
                              {s.overdue ? (
                                <Badge variant="destructive">{s.overdue} overdue</Badge>
                              ) : null}
                            </span>
                          ) : null}
                        </span>
                        {s.status === "in_progress" ? (
                          <span className="grid gap-1.5">
                            <span className="text-muted-foreground text-right text-xs tabular-nums">
                              {s.done} of {s.total} done
                            </span>
                            <ProgressBar done={s.done} total={s.total} />
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-sm sm:text-right">
                            {s.status === "completed" && s.completed_at
                              ? `Completed ${formatDate(s.completed_at.slice(0, 10))}`
                              : "Cancelled"}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {canManage && featureOn && available.length === 0 && filter === "open" ? (
                <p className="text-muted-foreground text-sm">
                  Everyone already has a setup in progress, or there are no active staff.{" "}
                  <Button asChild variant="link" className="h-auto p-0">
                    <Link href={`/w/${slug}/staff/new`}>Add a staff member</Link>
                  </Button>
                </p>
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
