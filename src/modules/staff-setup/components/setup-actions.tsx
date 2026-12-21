"use client";

import { useActionState, useRef, useState } from "react";
import { FileUpIcon, PlayIcon, PlusIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { ActionButton, ActionDialog } from "@/components/action-forms";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, errorProps } from "@/components/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/overlays";
import { initialFormState } from "@/lib/forms";
import { SETUP_ITEM_OWNER, type SetupItemOwner } from "@/lib/copy/setup";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/copy/staff";
import {
  addSetupItem,
  cancelSetup,
  completeMySetupItem,
  prepareSetupUpload,
  setSetupItemStatus,
  startSetup,
  submitSetupDocument,
} from "../server/actions";

// ---------------------------------------------------------------------------
// Start a setup
// ---------------------------------------------------------------------------
type StaffOption = {
  id: string;
  full_name: string;
  job_title: string | null;
  start_date: string | null;
};
type TemplateOption = { id: string; name: string; itemCount: number };

export function StartSetupDialog({
  slug,
  staff,
  templates,
  today,
  fixedStaffId,
  trigger,
}: {
  slug: string;
  staff: StaffOption[];
  templates: TemplateOption[];
  today: string;
  /** From a staff record: the person is already chosen. */
  fixedStaffId?: string;
  trigger?: React.ReactNode;
}) {
  const [staffId, setStaffId] = useState(fixedStaffId ?? staff[0]?.id ?? "");
  const chosen = staff.find((s) => s.id === staffId);
  const [startDate, setStartDate] = useState(chosen?.start_date ?? today);
  return (
    <ActionDialog
      title="Start a new staff setup"
      description="Their checklist is copied from the one you choose. You can add items to their copy afterwards."
      action={startSetup}
      hidden={{ slug, startDate, ...(fixedStaffId ? { employeeId: fixedStaffId } : {}) }}
      submitLabel="Start setup"
      trigger={
        trigger ?? (
          <Button>
            <PlayIcon /> Start a setup
          </Button>
        )
      }
    >
      {(state) => (
        <>
          {fixedStaffId ? null : (
            <Field label="Staff member" htmlFor="employeeId" error={state.fieldErrors?.employeeId}>
              <NativeSelect
                id="employeeId"
                name="employeeId"
                value={staffId}
                onChange={(e) => {
                  setStaffId(e.target.value);
                  const s = staff.find((x) => x.id === e.target.value);
                  if (s?.start_date) setStartDate(s.start_date);
                }}
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                    {s.job_title ? ` (${s.job_title})` : ""}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field label="Checklist" htmlFor="templateId" error={state.fieldErrors?.templateId}>
            <NativeSelect id="templateId" name="templateId" defaultValue={templates[0]?.id ?? ""}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.itemCount} item{t.itemCount === 1 ? "" : "s"})
                </option>
              ))}
              <option value="">An empty checklist (add items yourself)</option>
            </NativeSelect>
          </Field>
          <Field
            label="First day at work"
            htmlFor="startDate-input"
            hint="Due dates count from this day."
            error={state.fieldErrors?.startDate}
          >
            <Input
              id="startDate-input"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

// ---------------------------------------------------------------------------
// Manager actions on one item
// ---------------------------------------------------------------------------
export function ItemStatusButton({
  slug,
  id,
  status,
  label,
  variant = "outline",
}: {
  slug: string;
  id: string;
  status: "done" | "skipped" | "pending";
  label: string;
  variant?: "outline" | "default" | "ghost";
}) {
  return (
    <ActionButton action={setSetupItemStatus} hidden={{ slug, id, status }} variant={variant}>
      {status === "pending" ? <Undo2Icon /> : null}
      {label}
    </ActionButton>
  );
}

/** Send a handed-in document back with a note saying what's wrong. */
export function AskAgainDialog({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionDialog
      title="Ask for it again"
      description="Say what's wrong. They see your note and can upload a new file."
      action={setSetupItemStatus}
      hidden={{ slug, id, status: "pending" }}
      submitLabel="Send back"
      trigger={
        <Button variant="ghost" size="sm">
          Ask again
        </Button>
      }
    >
      {(state) => (
        <Field label="Note for the staff member" htmlFor="note" error={state.fieldErrors?.note}>
          <Textarea
            id="note"
            name="note"
            rows={3}
            maxLength={500}
            placeholder="For example: the photo is blurry, please upload a clearer one."
          />
        </Field>
      )}
    </ActionDialog>
  );
}

export function AddSetupItemDialog({ slug, setupId }: { slug: string; setupId: string }) {
  const [kind, setKind] = useState<"task" | "document">("task");
  return (
    <ActionDialog
      title="Add to this checklist"
      description="Only this staff member's checklist changes. Your saved checklists stay as they are."
      action={addSetupItem}
      hidden={{ slug, setupId, kind }}
      submitLabel="Add item"
      trigger={
        <Button variant="outline" size="sm">
          <PlusIcon /> Add item
        </Button>
      }
    >
      {(state) => (
        <>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Type</legend>
            <div className="bg-subtle inline-flex w-fit rounded-lg p-1">
              {(
                [
                  ["task", "Task"],
                  ["document", "Document to upload"],
                ] as const
              ).map(([k, label]) => (
                <label
                  key={k}
                  className="has-[:checked]:bg-surface has-[:checked]:text-walnut text-muted-foreground cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold has-[:checked]:shadow-xs"
                >
                  <input
                    type="radio"
                    name="kind-choice"
                    checked={kind === k}
                    onChange={() => setKind(k)}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Title" htmlFor="title" error={state.fieldErrors?.title}>
            <Input id="title" name="title" maxLength={150} {...errorProps(state, "title")} />
          </Field>
          {kind === "task" ? (
            <Field label="Who does it" htmlFor="owner">
              <NativeSelect id="owner" name="owner" defaultValue="manager">
                {(Object.keys(SETUP_ITEM_OWNER) as SetupItemOwner[]).map((o) => (
                  <option key={o} value={o}>
                    {SETUP_ITEM_OWNER[o]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : (
            <>
              <input type="hidden" name="owner" value="staff" />
              <Field label="Kind of document" htmlFor="documentCategory">
                <NativeSelect id="documentCategory" name="documentCategory" defaultValue="other">
                  {(Object.keys(DOCUMENT_CATEGORIES) as DocumentCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {DOCUMENT_CATEGORIES[c]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </>
          )}
          <Field label="Due date (optional)" htmlFor="dueDate" error={state.fieldErrors?.dueDate}>
            <Input id="dueDate" name="dueDate" type="date" />
          </Field>
          <Field label="Notes (optional)" htmlFor="details" error={state.fieldErrors?.details}>
            <Textarea id="details" name="details" rows={2} maxLength={1000} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="required"
              defaultChecked
              className="size-4 accent-[var(--brand-yellow)]"
            />
            Must be done before the setup is complete
          </label>
        </>
      )}
    </ActionDialog>
  );
}

export function CancelSetupButton({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionButton
      action={cancelSetup}
      hidden={{ slug, id }}
      variant="ghost"
      confirm="Cancel this setup? The checklist is kept in their history."
    >
      Cancel setup
    </ActionButton>
  );
}

// ---------------------------------------------------------------------------
// The staff member
// ---------------------------------------------------------------------------
export function CompleteMyItemButton({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionButton action={completeMySetupItem} hidden={{ slug, id }} variant="default">
      Mark as done
    </ActionButton>
  );
}

/** Upload a requested document: signed upload first, then hand it in. */
export function UploadRequestedDocument({
  slug,
  itemId,
  title,
}: {
  slug: string;
  itemId: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(
    async (prev: Parameters<typeof submitSetupDocument>[0], data: FormData) => {
      const result = await submitSetupDocument(prev, data);
      if (result.status === "success") {
        if (result.message) toast.success(result.message);
        setOpen(false);
      }
      return result;
    },
    initialFormState,
  );
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    if (path) return; // already uploaded: submit normally
    event.preventDefault();
    setError(null);
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    setUploading(true);
    try {
      const prepared = await prepareSetupUpload({
        slug,
        itemId,
        fileName: file.name,
        size: file.size,
        type: file.type,
      });
      if (!prepared.ok) {
        setError(prepared.message);
        return;
      }
      const res = await fetch(prepared.url, {
        method: "PUT",
        headers: { "content-type": file.type, "x-upsert": "false" },
        body: file,
      });
      if (!res.ok) {
        setError("The upload didn't finish. Check your connection and try again.");
        return;
      }
      setPath(prepared.path);
      queueMicrotask(() => formRef.current?.requestSubmit());
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setFile(null);
          setPath("");
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <FileUpIcon /> Upload
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            PDF, Word document or photo, up to 10 MB. Only you and the people who manage your record
            can see it.
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} action={action} onSubmit={upload} className="grid gap-4">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="itemId" value={itemId} />
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="name" value={title} />
          {error ? (
            <p role="alert" className="text-destructive text-sm font-medium">
              {error}
            </p>
          ) : null}
          {state.status === "error" ? <FormMessage state={state} /> : null}
          <Field label="File" htmlFor={`file-${itemId}`}>
            <Input
              id={`file-${itemId}`}
              type="file"
              accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPath("");
              }}
            />
          </Field>
          <div className="flex justify-end">
            <SubmitButton disabled={uploading} pendingLabel="Saving…">
              {uploading ? "Uploading…" : "Upload"}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
