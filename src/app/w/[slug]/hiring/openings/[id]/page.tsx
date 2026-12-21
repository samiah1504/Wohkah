import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, FileTextIcon, LinkIcon, StarIcon, UsersIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { Alert, Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/phone";
import { OPENING_STATUS, SOURCES, STAGES, type ApplicantStage } from "@/lib/copy/recruitment";
import { branchOptions, getOpening, listApplicants } from "@/modules/recruitment/server/queries";
import { OpeningForm } from "@/modules/recruitment/components/opening-form";
import {
  AddApplicantDialog,
  CopyLinkButton,
  OpeningStatusButtons,
} from "@/modules/recruitment/components/hiring-actions";

export const metadata: Metadata = { title: "Job opening" };

const VIEWS = ["applicants", "details"] as const;

export default function OpeningPage(props: PageProps<"/w/[slug]/hiring/openings/[id]">) {
  return (
    <TenantPage params={props.params} anyOf={["recruitment.manage"]}>
      {async (ctx) => {
        const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
        const slug = ctx.company.slug;
        const base = `/w/${slug}/hiring`;
        const opening = await getOpening(ctx, id);
        if (!opening) notFound();
        const view = VIEWS.includes(sp.view as (typeof VIEWS)[number])
          ? (sp.view as (typeof VIEWS)[number])
          : "applicants";
        const stageFilter = Object.hasOwn(STAGES, String(sp.stage))
          ? (sp.stage as ApplicantStage)
          : null;
        const featureOn = hasFeature(ctx, "recruitment");
        const [applicants, branches] = await Promise.all([
          listApplicants(ctx, opening.id),
          view === "details" ? branchOptions(ctx) : Promise.resolve([]),
        ]);
        const shown = stageFilter ? applicants.filter((a) => a.stage === stageFilter) : applicants;
        const link = `${env.appUrl}/apply/${opening.public_token}`;
        const here = `${base}/openings/${opening.id}`;
        return (
          <div className="grid gap-6">
            <Link
              href={base}
              className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
            >
              <ArrowLeftIcon className="size-4" aria-hidden /> Hiring
            </Link>
            <PageHeader
              className="mb-0"
              title={opening.title}
              description={
                opening.opened_at
                  ? `First opened ${formatDate(opening.opened_at.slice(0, 10))}`
                  : "Not shared yet"
              }
              actions={
                <Badge variant={OPENING_STATUS[opening.status].tone}>
                  {OPENING_STATUS[opening.status].label}
                </Badge>
              }
            />
            {sp.saved === "1" ? <Alert variant="success">Job opening saved.</Alert> : null}
            {sp.deleted === "1" ? <Alert variant="success">Applicant deleted.</Alert> : null}
            {!featureOn ? (
              <UpgradePrompt
                prompt={featurePrompt(slug, ctx.plan.code, "recruitment")}
                canManage={can(ctx, "subscription.manage")}
              />
            ) : (
              <section
                aria-labelledby="share"
                className="bg-surface grid gap-3 rounded-xl border px-5 py-4"
              >
                <h2 id="share" className="flex items-center gap-2 font-semibold">
                  <LinkIcon className="size-4" aria-hidden /> Application link
                </h2>
                {opening.status === "open" ? (
                  <>
                    <p className="text-muted-foreground text-sm">
                      Share this link on WhatsApp, social media or your website. Anyone with it can
                      apply
                      {opening.closing_date ? ` until ${formatDate(opening.closing_date)}` : ""}.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="bg-subtle min-w-0 flex-1 truncate rounded-md px-3 py-2 text-xs">
                        {link}
                      </code>
                      <CopyLinkButton url={link} />
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {opening.status === "draft"
                      ? "Check the details, then start taking applications to get the link."
                      : "Applications are closed, so the link doesn't work."}
                  </p>
                )}
                <OpeningStatusButtons slug={slug} id={opening.id} status={opening.status} />
              </section>
            )}

            <nav
              aria-label="Job opening"
              className="-mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
            >
              <ul className="flex gap-6">
                {(
                  [
                    ["applicants", `Applicants (${applicants.length})`, here],
                    ["details", "Job details", `${here}?view=details`],
                  ] as const
                ).map(([key, label, href]) => (
                  <li key={key}>
                    <Link
                      href={href}
                      aria-current={view === key ? "page" : undefined}
                      className={cn(
                        "-mb-px block border-b-2 py-3 text-sm font-semibold whitespace-nowrap",
                        view === key
                          ? "border-primary text-walnut"
                          : "text-muted-foreground hover:text-foreground border-transparent",
                      )}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {view === "details" ? (
              <OpeningForm
                slug={slug}
                cancelHref={here}
                branches={branches}
                opening={{
                  id: opening.id,
                  title: opening.title,
                  branchId: opening.branch_id,
                  employmentType: opening.employment_type,
                  location: opening.location,
                  salaryText: opening.salary_text,
                  closingDate: opening.closing_date,
                  description: opening.description,
                  askCoverLetter: opening.ask_cover_letter,
                }}
              />
            ) : (
              <section aria-label="Applicants" className="grid gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <nav aria-label="Filter by stage" className="flex flex-1 flex-wrap gap-2">
                    {[null, ...(Object.keys(STAGES) as ApplicantStage[])].map((s) => {
                      const count = s
                        ? applicants.filter((a) => a.stage === s).length
                        : applicants.length;
                      if (s && count === 0) return null;
                      return (
                        <Link
                          key={s ?? "all"}
                          href={s ? `${here}?stage=${s}` : here}
                          aria-current={stageFilter === s ? "page" : undefined}
                          className={cn(
                            "rounded-full border px-3 py-1 text-sm font-semibold",
                            stageFilter === s
                              ? "border-walnut bg-walnut text-white"
                              : "bg-surface text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {s ? STAGES[s].label : "All"} ({count})
                        </Link>
                      );
                    })}
                  </nav>
                  {featureOn ? <AddApplicantDialog slug={slug} openingId={opening.id} /> : null}
                </div>
                {shown.length === 0 ? (
                  <EmptyState
                    icon={<UsersIcon />}
                    title={applicants.length ? "No applicants at this stage" : "No applicants yet"}
                    description={
                      applicants.length
                        ? undefined
                        : "When people apply through the link, or you add them, they appear here."
                    }
                  />
                ) : (
                  <ul className="bg-surface divide-y rounded-xl border">
                    {shown.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`${base}/applicants/${a.id}`}
                          className="hover:bg-subtle/50 grid gap-1 px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4"
                        >
                          <span className="min-w-0">
                            <span className="block font-semibold">
                              {a.first_name} {a.last_name}
                            </span>
                            <span className="text-muted-foreground block truncate text-sm">
                              {[a.email, a.phone ? formatPhone(a.phone) : null]
                                .filter(Boolean)
                                .join(" · ") || SOURCES[a.source]}
                            </span>
                          </span>
                          <span className="flex flex-wrap items-center gap-3 text-sm">
                            {a.cv_path ? (
                              <span className="text-muted-foreground inline-flex items-center gap-1">
                                <FileTextIcon className="size-4" aria-hidden /> CV
                              </span>
                            ) : null}
                            {a.rating ? (
                              <span className="text-walnut inline-flex items-center gap-1">
                                <StarIcon className="fill-primary size-4" aria-hidden />
                                {a.rating}
                                <span className="sr-only"> out of 5</span>
                              </span>
                            ) : null}
                            <Badge variant={STAGES[a.stage].tone}>{STAGES[a.stage].label}</Badge>
                            <span className="text-muted-foreground">
                              {formatDate(a.created_at.slice(0, 10))}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        );
      }}
    </TenantPage>
  );
}
