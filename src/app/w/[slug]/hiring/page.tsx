import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseIcon, CalendarClockIcon, PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate, formatDateTime } from "@/lib/dates";
import { EMPLOYMENT_TYPES } from "@/lib/copy/staff";
import { ACTIVE_STAGES, HIRING_COPY, OPENING_STATUS, STAGES } from "@/lib/copy/recruitment";
import { listOpenings, myInterviews } from "@/modules/recruitment/server/queries";

export const metadata: Metadata = { title: HIRING_COPY.title };

export default function HiringPage(props: PageProps<"/w/[slug]/hiring">) {
  // Any member: interviewers without the hiring permission see their interviews here.
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const base = `/w/${slug}/hiring`;
        const manage = can(ctx, "recruitment.manage");
        const featureOn = hasFeature(ctx, "recruitment");
        const [openings, interviews] = await Promise.all([
          manage ? listOpenings(ctx) : Promise.resolve([]),
          myInterviews(ctx),
        ]);
        const upcoming = interviews.filter(
          (i) =>
            ACTIVE_STAGES.includes(i.applicant.stage) &&
            i.status === "scheduled" &&
            new Date(i.scheduled_at).getTime() > Date.now() - 3600e3,
        );
        return (
          <>
            <PageHeader
              title={HIRING_COPY.title}
              description={
                manage ? HIRING_COPY.description : "Interviews you've been asked to take part in."
              }
              actions={
                manage && featureOn ? (
                  <Button asChild>
                    <Link href={`${base}/openings/new`}>
                      <PlusIcon /> New job opening
                    </Link>
                  </Button>
                ) : null
              }
            />
            <div className="grid gap-8">
              {manage && !featureOn ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "recruitment")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : null}

              {upcoming.length ? (
                <section aria-labelledby="my-interviews" className="grid gap-3">
                  <h2 id="my-interviews" className="font-heading text-lg font-bold">
                    Your interviews
                  </h2>
                  <ul className="bg-surface divide-y rounded-xl border">
                    {upcoming.map((i) => (
                      <li key={i.id}>
                        <Link
                          href={`${base}/applicants/${i.applicant.id}`}
                          className="hover:bg-subtle/50 flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5"
                        >
                          <CalendarClockIcon className="text-muted-foreground size-4" aria-hidden />
                          <span className="font-semibold">
                            {i.applicant.first_name} {i.applicant.last_name}
                          </span>
                          <span className="text-muted-foreground text-sm">
                            {i.applicant.opening?.title}
                          </span>
                          <span className="ml-auto text-sm">
                            {formatDateTime(i.scheduled_at, ctx.company.timezone)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {manage ? (
                <section aria-labelledby="openings" className="grid gap-3">
                  <h2 id="openings" className="font-heading text-lg font-bold">
                    Job openings
                  </h2>
                  {openings.length === 0 ? (
                    <EmptyState
                      icon={<BriefcaseIcon />}
                      title="No job openings yet"
                      description="Create a job opening, then share its application link on WhatsApp, social media or your website. Applications arrive here."
                    />
                  ) : (
                    <ul className="grid gap-3">
                      {openings.map((o) => {
                        const active = ACTIVE_STAGES.reduce((n, s) => n + (o.counts[s] ?? 0), 0);
                        return (
                          <li key={o.id}>
                            <Link
                              href={`${base}/openings/${o.id}`}
                              className="bg-surface hover:border-walnut/40 grid gap-3 rounded-xl border px-5 py-4 transition-colors"
                            >
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="font-heading text-base font-bold">{o.title}</span>
                                <Badge variant={OPENING_STATUS[o.status].tone}>
                                  {OPENING_STATUS[o.status].label}
                                </Badge>
                                <span className="text-muted-foreground ml-auto text-sm">
                                  {o.total} applicant{o.total === 1 ? "" : "s"}
                                  {active ? ` · ${active} in progress` : ""}
                                </span>
                              </div>
                              <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
                                <span>{EMPLOYMENT_TYPES[o.employment_type]}</span>
                                {o.branch ? <span>{o.branch.name}</span> : null}
                                {o.location ? <span>{o.location}</span> : null}
                                {o.closing_date ? (
                                  <span>Closes {formatDate(o.closing_date)}</span>
                                ) : null}
                              </div>
                              {o.total ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {(Object.keys(STAGES) as (keyof typeof STAGES)[])
                                    .filter((s) => o.counts[s])
                                    .map((s) => (
                                      <Badge key={s} variant="outline">
                                        {STAGES[s].label}: {o.counts[s]}
                                      </Badge>
                                    ))}
                                </div>
                              ) : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              ) : upcoming.length === 0 ? (
                <EmptyState
                  icon={<CalendarClockIcon />}
                  title="No interviews for you"
                  description="When you're asked to interview someone, it shows here."
                />
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
