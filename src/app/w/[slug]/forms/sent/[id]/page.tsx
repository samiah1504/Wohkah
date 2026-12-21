import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { can } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/dates";
import { getAssignment } from "@/modules/forms/server/queries";
import { ReviewButtons, WithdrawButton } from "@/modules/forms/components/form-actions";
import { AnswersList, AssignmentStatusBadge } from "@/modules/forms/components/answers";

export const metadata: Metadata = { title: "Form answers" };

export default function SentFormPage(props: PageProps<"/w/[slug]/forms/sent/[id]">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.view"]}>
      {async (ctx) => {
        const { id } = await props.params;
        const slug = ctx.company.slug;
        const a = await getAssignment(ctx, id);
        if (!a) notFound();
        const tz = ctx.company.timezone;
        const mapsToRecord = a.fields.some((f) => f.maps_to);
        return (
          <div className="mx-auto grid max-w-3xl gap-6">
            <Link
              href={`/w/${slug}/forms`}
              className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
            >
              <ArrowLeftIcon className="size-4" aria-hidden /> Sent forms
            </Link>
            <PageHeader
              className="mb-0"
              title={a.form_name}
              description={
                <>
                  For{" "}
                  <Link
                    href={`/w/${slug}/staff/${a.employee.id}`}
                    className="text-walnut font-semibold hover:underline"
                  >
                    {a.employee.full_name}
                  </Link>{" "}
                  · sent {formatDate(a.created_at.slice(0, 10))}
                  {a.due_date ? ` · due ${formatDate(a.due_date)}` : ""}
                </>
              }
              actions={<AssignmentStatusBadge status={a.status} />}
            />
            {a.status === "returned" && a.note ? (
              <p className="bg-sand/60 text-walnut rounded-lg px-4 py-3 text-sm">
                <strong>Sent back:</strong> {a.note}
              </p>
            ) : null}
            {a.answers === null ? (
              <p className="bg-subtle text-muted-foreground flex items-start gap-2 rounded-lg px-4 py-3 text-sm">
                <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                The answers to this form are private. Only people who can see private staff details
                can read them.
              </p>
            ) : a.status === "pending" ? (
              <p className="bg-surface text-muted-foreground rounded-xl border px-5 py-6 text-sm">
                {a.employee.full_name} hasn&apos;t sent their answers yet.
              </p>
            ) : (
              <>
                {a.submitted_at ? (
                  <p className="text-muted-foreground text-sm">
                    Answers sent in {formatDateTime(a.submitted_at, tz)}
                  </p>
                ) : null}
                <AnswersList fields={a.fields} answers={a.answers} />
              </>
            )}
            {a.status === "submitted" && a.answers !== null ? (
              <div className="bg-surface grid gap-3 rounded-xl border p-5">
                <p className="text-sm">
                  {mapsToRecord
                    ? "Approving saves the linked answers to their staff record. Send it back if anything needs changing."
                    : "Approve the answers, or send them back if anything needs changing."}
                </p>
                <ReviewButtons slug={slug} id={a.id} mapsToRecord={mapsToRecord} />
              </div>
            ) : null}
            {a.status === "approved" && a.reviewed_at ? (
              <p className="text-muted-foreground text-sm">
                Approved {formatDateTime(a.reviewed_at, tz)}.
              </p>
            ) : null}
            {can(ctx, "staff.manage") &&
            (a.status === "pending" || a.status === "returned" || a.status === "submitted") &&
            !a.setup_item_id ? (
              <div>
                <WithdrawButton slug={slug} id={a.id} />
              </div>
            ) : null}
          </div>
        );
      }}
    </TenantPage>
  );
}
