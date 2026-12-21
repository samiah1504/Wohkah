import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { formatDate } from "@/lib/dates";
import { getMyStaffRecordId } from "@/modules/staff/server/queries";
import { getAssignment } from "@/modules/forms/server/queries";
import { FillForm } from "@/modules/forms/components/form-actions";
import { AnswersList, AssignmentStatusBadge } from "@/modules/forms/components/answers";

export const metadata: Metadata = { title: "Form" };

/** A staff member fills in a form they were sent, or reads what they sent. */
export default function MyFormPage(props: PageProps<"/w/[slug]/me/forms/[id]">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const { id } = await props.params;
        const slug = ctx.company.slug;
        const [me, a] = await Promise.all([getMyStaffRecordId(ctx), getAssignment(ctx, id)]);
        if (!a || !me || a.employee.id !== me) notFound();
        const open = a.status === "pending" || a.status === "returned";
        return (
          <div className="mx-auto grid max-w-2xl gap-6">
            <Link
              href={`/w/${slug}/me?tab=forms`}
              className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
            >
              <ArrowLeftIcon className="size-4" aria-hidden /> My forms
            </Link>
            <PageHeader
              className="mb-0"
              title={a.form_name}
              description={
                a.due_date && open ? `Please send it by ${formatDate(a.due_date)}.` : undefined
              }
              actions={<AssignmentStatusBadge status={a.status} self />}
            />
            {a.status === "returned" && a.note ? (
              <p className="bg-sand/60 text-walnut rounded-lg px-4 py-3 text-sm">
                <strong>Note from your manager:</strong> {a.note}
              </p>
            ) : null}
            {a.is_private ? (
              <p className="text-muted-foreground bg-subtle flex items-start gap-2 rounded-lg px-4 py-3 text-sm">
                <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                Your answers are private. Only you and the people who can see private staff details
                can read them.
              </p>
            ) : null}
            {open ? (
              <FillForm slug={slug} id={a.id} fields={a.fields} previous={a.answers} />
            ) : (
              <AnswersList fields={a.fields} answers={a.answers ?? {}} />
            )}
          </div>
        );
      }}
    </TenantPage>
  );
}
