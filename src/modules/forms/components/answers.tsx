import Link from "next/link";
import { ClipboardListIcon, LinkIcon } from "lucide-react";
import { Badge } from "@/components/ui/display";
import { formatDate } from "@/lib/dates";
import { ASSIGNMENT_STATUS, MAP_TARGETS } from "@/lib/copy/forms";
import type { Answer, SnapshotField } from "../schemas";
import type { AssignmentRow } from "../server/queries";

export function formatAnswer(field: SnapshotField, value: Answer | undefined): string {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))
    return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return value;
}

/** The answers, question by question. Linked questions show where they save. */
export function AnswersList({
  fields,
  answers,
}: {
  fields: SnapshotField[];
  answers: Record<string, Answer>;
}) {
  return (
    <dl className="bg-surface divide-y rounded-xl border">
      {fields.map((f) => (
        <div
          key={f.id}
          className="grid gap-1 px-5 py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4"
        >
          <dt className="text-muted-foreground text-sm">
            {f.label}
            {f.maps_to && MAP_TARGETS[f.maps_to] ? (
              <span className="text-walnut mt-0.5 flex items-center gap-1 text-xs font-semibold">
                <LinkIcon className="size-3" aria-hidden /> Saves to{" "}
                {MAP_TARGETS[f.maps_to]!.label.toLowerCase()}
              </span>
            ) : null}
          </dt>
          <dd className="text-sm font-medium break-words whitespace-pre-line">
            {formatAnswer(f, answers[f.id])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AssignmentStatusBadge({
  status,
  self = false,
}: {
  status: AssignmentRow["status"];
  self?: boolean;
}) {
  const s = ASSIGNMENT_STATUS[status];
  return <Badge variant={s.tone}>{self ? s.staffLabel : s.label}</Badge>;
}

/** A list of forms sent to staff (manager view) or to me (staff portal). */
export function AssignmentList({
  rows,
  hrefFor,
  self = false,
  showPerson = true,
  empty,
}: {
  rows: AssignmentRow[];
  hrefFor: (row: AssignmentRow) => string;
  self?: boolean;
  showPerson?: boolean;
  empty: { title: string; description?: string };
}) {
  if (rows.length === 0) {
    return (
      <div className="bg-surface flex flex-col items-center gap-3 rounded-xl border px-6 py-12 text-center">
        <ClipboardListIcon className="text-muted-foreground size-6" aria-hidden />
        <p className="font-medium">{empty.title}</p>
        {empty.description ? (
          <p className="text-muted-foreground max-w-sm text-sm">{empty.description}</p>
        ) : null}
      </div>
    );
  }
  return (
    <ul className="bg-surface divide-y overflow-hidden rounded-xl border">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            href={hrefFor(r)}
            className="hover:bg-subtle/60 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {showPerson ? r.employee.full_name : r.form_name}
              </span>
              <span className="text-muted-foreground block truncate text-xs">
                {showPerson ? `${r.form_name} · ` : ""}
                {r.status === "submitted" && r.submitted_at
                  ? `sent in ${formatDate(r.submitted_at.slice(0, 10))}`
                  : r.due_date
                    ? `due ${formatDate(r.due_date)}`
                    : `sent ${formatDate(r.created_at.slice(0, 10))}`}
              </span>
            </span>
            {self && (r.status === "pending" || r.status === "returned") ? (
              <span className="bg-primary text-walnut rounded-md px-3 py-1.5 text-sm font-semibold">
                {r.status === "returned" ? "Update and send" : "Fill in"}
              </span>
            ) : (
              <AssignmentStatusBadge status={r.status} self={self} />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
