import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  DownloadIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
} from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { formatDate, formatDateTime, todayIn } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { RECOMMENDATIONS, SOURCES, STAGES, describeApplicantEvent } from "@/lib/copy/recruitment";
import { getApplicant, interviewerOptions } from "@/modules/recruitment/server/queries";
import {
  CancelInterviewButton,
  DeleteApplicantButton,
  FeedbackDialog,
  HireDialog,
  NoteDialog,
  RatingControl,
  ScheduleInterviewDialog,
  StageButtons,
} from "@/modules/recruitment/components/hiring-actions";

export const metadata: Metadata = { title: "Applicant" };

export default function ApplicantPage(props: PageProps<"/w/[slug]/hiring/applicants/[id]">) {
  // Any member: the database shows this applicant only to people who manage
  // hiring and to the interviewers named for them.
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
        const slug = ctx.company.slug;
        const base = `/w/${slug}/hiring`;
        const a = await getApplicant(ctx, id);
        if (!a) notFound();
        const tz = ctx.company.timezone;
        const manage = can(ctx, "recruitment.manage");
        const featureOn = hasFeature(ctx, "recruitment");
        const members = manage ? await interviewerOptions(ctx) : [];
        const nameOf = new Map(members.map((m) => [m.id, m.name]));
        const closed = ["hired", "rejected", "withdrawn"].includes(a.stage);
        const canHire = manage && featureOn && can(ctx, "staff.manage") && !closed;

        return (
          <div className="grid gap-6">
            <Link
              href={manage ? `${base}/openings/${a.opening.id}` : base}
              className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
            >
              <ArrowLeftIcon className="size-4" aria-hidden /> {a.opening.title}
            </Link>
            <PageHeader
              className="mb-0"
              title={`${a.first_name} ${a.last_name}`}
              description={`${SOURCES[a.source as keyof typeof SOURCES]} · ${formatDate(a.created_at.slice(0, 10))}`}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={STAGES[a.stage].tone}>{STAGES[a.stage].label}</Badge>
                  {canHire ? (
                    <HireDialog
                      slug={slug}
                      id={a.id}
                      jobTitle={a.opening.title}
                      defaultStart={todayIn(tz)}
                    />
                  ) : null}
                </div>
              }
            />
            {sp.added === "1" ? <Alert variant="success">Applicant added.</Alert> : null}
            {a.employee_id ? (
              <Alert variant="success">
                Hired.{" "}
                <Link
                  href={`/w/${slug}/staff/${a.employee_id}`}
                  className="font-semibold underline"
                >
                  Open their staff record
                </Link>
              </Alert>
            ) : null}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="grid content-start gap-6">
                <section
                  aria-label="Contact details"
                  className="bg-surface grid gap-3 rounded-xl border px-5 py-4 text-sm"
                >
                  {a.email ? (
                    <a
                      href={`mailto:${a.email}`}
                      className="flex items-center gap-2 hover:underline"
                    >
                      <MailIcon className="text-muted-foreground size-4" aria-hidden /> {a.email}
                    </a>
                  ) : null}
                  {a.phone ? (
                    <a href={`tel:${a.phone}`} className="flex items-center gap-2 hover:underline">
                      <PhoneIcon className="text-muted-foreground size-4" aria-hidden />{" "}
                      {formatPhone(a.phone)}
                    </a>
                  ) : null}
                  {a.cvUrl ? (
                    <Button variant="outline" size="sm" className="w-fit" asChild>
                      <a href={a.cvUrl}>
                        <DownloadIcon /> Download CV{a.cv_name ? ` (${a.cv_name})` : ""}
                      </a>
                    </Button>
                  ) : (
                    <p className="text-muted-foreground">No CV.</p>
                  )}
                </section>

                {a.cover_letter ? (
                  <section aria-labelledby="message" className="grid gap-2">
                    <h2 id="message" className="font-heading text-lg font-bold">
                      Why they want the job
                    </h2>
                    <p className="bg-surface rounded-xl border px-5 py-4 text-sm leading-relaxed whitespace-pre-line">
                      {a.cover_letter}
                    </p>
                  </section>
                ) : null}

                <section aria-labelledby="interviews" className="grid gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="interviews" className="font-heading text-lg font-bold">
                      Interviews
                    </h2>
                    {manage && featureOn && !closed ? (
                      <ScheduleInterviewDialog slug={slug} id={a.id} members={members} />
                    ) : null}
                  </div>
                  {a.interviews.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No interviews arranged.</p>
                  ) : (
                    <ul className="grid gap-3">
                      {a.interviews.map((i) => {
                        const feedback = a.feedback.filter((f) => f.interview_id === i.id);
                        const mine = feedback.find((f) => f.member_id === ctx.memberId);
                        const isInterviewer = i.interviewer_member_ids.includes(ctx.memberId);
                        return (
                          <li
                            key={i.id}
                            className="bg-surface grid gap-3 rounded-xl border px-5 py-4"
                          >
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <CalendarClockIcon
                                className="text-muted-foreground size-4"
                                aria-hidden
                              />
                              <span className="font-semibold">
                                {formatDateTime(i.scheduled_at, tz)}
                              </span>
                              <span className="text-muted-foreground text-sm">
                                {i.duration_minutes} minutes
                              </span>
                              {i.status === "cancelled" ? (
                                <Badge variant="neutral">Cancelled</Badge>
                              ) : null}
                              <span className="ml-auto flex gap-2">
                                {i.status !== "cancelled" && (isInterviewer || manage) ? (
                                  <FeedbackDialog slug={slug} interviewId={i.id} existing={mine} />
                                ) : null}
                                {manage && i.status === "scheduled" ? (
                                  <CancelInterviewButton slug={slug} id={i.id} />
                                ) : null}
                              </span>
                            </div>
                            {i.location ? (
                              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                                <MapPinIcon className="size-4" aria-hidden /> {i.location}
                              </p>
                            ) : null}
                            {manage && i.interviewer_member_ids.length ? (
                              <p className="text-muted-foreground text-sm">
                                With{" "}
                                {i.interviewer_member_ids
                                  .map((m) => nameOf.get(m) ?? "a former member")
                                  .join(", ")}
                              </p>
                            ) : null}
                            {feedback.length ? (
                              <ul className="grid gap-2 border-t pt-3">
                                {feedback.map((f) => (
                                  <li key={f.id} className="grid gap-1 text-sm">
                                    <span className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold">
                                        {f.member_id === ctx.memberId
                                          ? "You"
                                          : (nameOf.get(f.member_id) ?? "Interviewer")}
                                      </span>
                                      <Badge variant={RECOMMENDATIONS[f.recommendation].tone}>
                                        {RECOMMENDATIONS[f.recommendation].label}
                                      </Badge>
                                      {f.rating ? (
                                        <span className="text-muted-foreground">
                                          {f.rating} out of 5
                                        </span>
                                      ) : null}
                                    </span>
                                    {f.notes ? (
                                      <span className="text-muted-foreground whitespace-pre-line">
                                        {f.notes}
                                      </span>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="grid content-start gap-6">
                {manage ? (
                  <section
                    aria-labelledby="progress"
                    className="bg-surface grid gap-4 rounded-xl border px-5 py-4"
                  >
                    <h2 id="progress" className="font-semibold">
                      Progress
                    </h2>
                    <div className="grid gap-1">
                      <span className="text-muted-foreground text-xs">Your rating</span>
                      <RatingControl slug={slug} id={a.id} rating={a.rating} />
                    </div>
                    {a.stage !== "hired" ? (
                      <div className="grid gap-2">
                        <span className="text-muted-foreground text-xs">Move to</span>
                        <StageButtons slug={slug} id={a.id} stage={a.stage} />
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {manage ? (
                  <section aria-labelledby="history" className="grid gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 id="history" className="font-semibold">
                        History and notes
                      </h2>
                      <NoteDialog slug={slug} id={a.id} />
                    </div>
                    <ol className="grid gap-3 border-l pl-4">
                      {a.events.map((e) => (
                        <li key={e.id} className="grid gap-0.5 text-sm">
                          <span
                            className={e.event === "note" ? "whitespace-pre-line" : "font-medium"}
                          >
                            {e.event === "note" ? (
                              <span className="text-muted-foreground font-semibold">Note: </span>
                            ) : null}
                            {describeApplicantEvent(e.event, e.details)}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {formatDateTime(e.created_at, tz)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}

                {manage && a.stage !== "hired" ? (
                  <div className="border-t pt-4">
                    <DeleteApplicantButton slug={slug} id={a.id} />
                  </div>
                ) : null}
              </aside>
            </div>
          </div>
        );
      }}
    </TenantPage>
  );
}
