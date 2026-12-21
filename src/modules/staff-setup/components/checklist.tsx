import Link from "next/link";
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
  FileTextIcon,
  ListChecksIcon,
  MinusCircleIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/display";
import { formatDate } from "@/lib/dates";
import {
  SETUP_ITEM_OWNER,
  SETUP_ITEM_STATUS,
  SETUP_STATUS,
  type SetupItemStatus,
} from "@/lib/copy/setup";
import { DOCUMENT_CATEGORIES } from "@/lib/copy/staff";
import { cn } from "@/lib/utils";
import type { Setup, SetupItem } from "../server/queries";
import {
  AddSetupItemDialog,
  AskAgainDialog,
  CancelSetupButton,
  CompleteMyItemButton,
  ItemStatusButton,
  UploadRequestedDocument,
} from "./setup-actions";

export function progressOf(items: SetupItem[]) {
  const counted = items.filter((i) => i.required);
  const done = counted.filter((i) => i.status === "done" || i.status === "skipped").length;
  return {
    done,
    total: counted.length,
    pct: counted.length ? Math.round((done / counted.length) * 100) : 100,
  };
}

export function ProgressBar({
  done,
  total,
  className,
}: {
  done: number;
  total: number;
  className?: string;
}) {
  const pct = total ? (done / total) * 100 : 100;
  return (
    <div
      className={cn("bg-subtle h-2 overflow-hidden rounded-full", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={`${done} of ${total} done`}
    >
      <div className="bg-primary h-full rounded-full" style={{ width: `${pct}%` }} />
    </div>
  );
}

function StatusIcon({ status }: { status: SetupItemStatus }) {
  if (status === "done")
    return <CheckCircle2Icon className="text-success size-5 shrink-0" aria-hidden />;
  if (status === "skipped")
    return <MinusCircleIcon className="text-taupe size-5 shrink-0" aria-hidden />;
  if (status === "submitted")
    return <CircleDashedIcon className="text-warning size-5 shrink-0" aria-hidden />;
  return <CircleIcon className="text-taupe/60 size-5 shrink-0" aria-hidden />;
}

function DueLabel({ item, today }: { item: SetupItem; today: string }) {
  if (!item.due_date || item.status === "done" || item.status === "skipped") return null;
  const overdue = item.status === "pending" && item.due_date < today;
  return (
    <span
      className={cn("inline-flex items-center gap-1", overdue && "text-destructive font-semibold")}
    >
      <ClockIcon className="size-3.5" aria-hidden />
      {overdue ? "Overdue: " : "Due "}
      {formatDate(item.due_date)}
    </span>
  );
}

/**
 * One setup checklist. `mode` decides the buttons: managers review and tick
 * anything; the staff member ticks their own tasks and uploads documents.
 */
export function SetupChecklist({
  slug,
  setup,
  mode,
  today,
  documentBase,
  canManage = false,
}: {
  slug: string;
  setup: Setup;
  mode: "manager" | "self";
  today: string;
  /** /w/[slug]/staff/[id]: documents open at `${documentBase}/documents/${id}`. */
  documentBase: string;
  canManage?: boolean;
}) {
  const open = setup.status === "in_progress";
  const { done, total } = progressOf(setup.items);
  const manage = mode === "manager" && canManage && open;
  return (
    <section aria-label={setup.title} className="bg-surface overflow-hidden rounded-xl border">
      <header className="grid gap-3 border-b p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-heading text-walnut text-lg font-bold">{setup.title}</h3>
            <p className="text-muted-foreground text-sm">
              First day {formatDate(setup.start_date)}
              {setup.status === "completed" && setup.completed_at
                ? ` · completed ${formatDate(setup.completed_at.slice(0, 10))}`
                : null}
              {setup.status === "cancelled" ? " · cancelled" : null}
            </p>
          </div>
          {open ? (
            <span className="text-walnut text-sm font-semibold tabular-nums">
              {done} of {total} done
            </span>
          ) : (
            <Badge variant={setup.status === "completed" ? "success" : "neutral"}>
              {SETUP_STATUS[setup.status]}
            </Badge>
          )}
        </div>
        {open ? <ProgressBar done={done} total={total} /> : null}
        {manage ? (
          <div className="flex flex-wrap gap-2">
            <AddSetupItemDialog slug={slug} setupId={setup.id} />
            <CancelSetupButton slug={slug} id={setup.id} />
          </div>
        ) : null}
      </header>
      {setup.items.length === 0 ? (
        <p className="text-muted-foreground px-5 py-6 text-sm">
          Nothing on this checklist yet.{manage ? " Add the first item." : ""}
        </p>
      ) : (
        <ol className="divide-y">
          {setup.items.map((item) => (
            <ChecklistRow
              key={item.id}
              slug={slug}
              item={item}
              mode={mode}
              open={open}
              manage={manage}
              today={today}
              documentBase={documentBase}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

function ChecklistRow({
  slug,
  item,
  mode,
  open,
  manage,
  today,
  documentBase,
}: {
  slug: string;
  item: SetupItem;
  mode: "manager" | "self";
  open: boolean;
  manage: boolean;
  today: string;
  documentBase: string;
}) {
  const s = SETUP_ITEM_STATUS[item.status];
  const finished = item.status === "done" || item.status === "skipped";
  const mine = mode === "self";
  return (
    <li className="flex flex-wrap items-start gap-3 px-5 py-4">
      <StatusIcon status={item.status} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "font-medium",
            finished && "text-muted-foreground line-through decoration-1",
          )}
        >
          {item.title}
          {!item.required ? (
            <span className="text-muted-foreground ml-2 text-xs font-normal no-underline">
              Optional
            </span>
          ) : null}
        </p>
        {item.details ? (
          <p className="text-muted-foreground mt-0.5 text-sm">{item.details}</p>
        ) : null}
        <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          <span>
            {mine
              ? item.owner === "staff"
                ? "For you"
                : "Your manager does this"
              : SETUP_ITEM_OWNER[item.owner]}
          </span>
          {item.kind === "document" && item.document_category ? (
            <span>{DOCUMENT_CATEGORIES[item.document_category]}</span>
          ) : null}
          <DueLabel item={item} today={today} />
        </p>
        {item.note && item.status === "pending" ? (
          <p className="bg-sand/60 text-walnut mt-2 rounded-md px-3 py-2 text-sm">
            <strong>Note from your manager:</strong> {item.note}
          </p>
        ) : item.note ? (
          <p className="text-muted-foreground mt-1 text-xs">Note: {item.note}</p>
        ) : null}
        {item.document_id ? (
          <a
            href={`${documentBase}/documents/${item.document_id}`}
            target="_blank"
            rel="noopener"
            className="text-walnut mt-2 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-2 hover:underline"
          >
            <FileTextIcon className="size-4" aria-hidden /> View the uploaded document
          </a>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.status !== "pending" ? <Badge variant={s.tone}>{s.label}</Badge> : null}
        {open && mine ? <SelfActions slug={slug} item={item} /> : null}
        {manage ? <ManagerActions slug={slug} item={item} /> : null}
      </div>
    </li>
  );
}

const linkClass = "text-walnut text-sm font-semibold underline-offset-2 hover:underline";

function SelfActions({ slug, item }: { slug: string; item: SetupItem }) {
  if (item.kind === "form" && item.form_assignment_id && item.status !== "pending") {
    return (
      <Link href={`/w/${slug}/me/forms/${item.form_assignment_id}`} className={linkClass}>
        View answers
      </Link>
    );
  }
  if (item.status !== "pending" || item.owner !== "staff") return null;
  if (item.kind === "form" && item.form_assignment_id)
    return (
      <Link
        href={`/w/${slug}/me/forms/${item.form_assignment_id}`}
        className="bg-primary text-walnut rounded-md px-3 py-1.5 text-sm font-semibold"
      >
        Fill in
      </Link>
    );
  if (item.kind === "task") return <CompleteMyItemButton slug={slug} id={item.id} />;
  if (item.kind === "document")
    return <UploadRequestedDocument slug={slug} itemId={item.id} title={item.title} />;
  if (item.kind === "contract")
    return (
      <Link
        href={`/w/${slug}/me?tab=contracts`}
        className="text-walnut text-sm font-semibold underline-offset-2 hover:underline"
      >
        Go to contracts
      </Link>
    );
  if (item.kind === "job_description")
    return (
      <Link
        href={`/w/${slug}/me?tab=job`}
        className="text-walnut text-sm font-semibold underline-offset-2 hover:underline"
      >
        Read it
      </Link>
    );
  return null;
}

function ManagerActions({ slug, item }: { slug: string; item: SetupItem }) {
  if (item.kind === "form" && item.form_assignment_id) {
    const href = `/w/${slug}/forms/sent/${item.form_assignment_id}`;
    if (item.status === "submitted")
      return (
        <Link
          href={href}
          className="bg-primary text-walnut rounded-md px-3 py-1.5 text-sm font-semibold"
        >
          Review answers
        </Link>
      );
    if (item.status === "pending")
      return (
        <>
          <Link href={href} className={linkClass}>
            View form
          </Link>
          <ItemStatusButton
            slug={slug}
            id={item.id}
            status="skipped"
            label="Not needed"
            variant="ghost"
          />
        </>
      );
  }
  if (item.status === "submitted") {
    return (
      <>
        <ItemStatusButton slug={slug} id={item.id} status="done" label="Accept" variant="default" />
        <AskAgainDialog slug={slug} id={item.id} />
      </>
    );
  }
  if (item.status === "pending") {
    return (
      <>
        <ItemStatusButton slug={slug} id={item.id} status="done" label="Mark as done" />
        <ItemStatusButton
          slug={slug}
          id={item.id}
          status="skipped"
          label="Not needed"
          variant="ghost"
        />
      </>
    );
  }
  return (
    <ItemStatusButton slug={slug} id={item.id} status="pending" label="Reopen" variant="ghost" />
  );
}

/** Shown when there's no setup at all. */
export function NoSetup({ self, action }: { self: boolean; action?: React.ReactNode }) {
  return (
    <div className="bg-surface flex flex-col items-center gap-3 rounded-xl border px-6 py-12 text-center">
      <ListChecksIcon className="text-muted-foreground size-6" aria-hidden />
      <p className="font-medium">{self ? "Nothing to set up." : "No setup checklist yet."}</p>
      <p className="text-muted-foreground max-w-sm text-sm">
        {self
          ? "When your manager starts your new staff setup, your checklist appears here."
          : "Start a setup to give them a checklist for their first days: documents to collect, their contract, and what you need to do."}
      </p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
