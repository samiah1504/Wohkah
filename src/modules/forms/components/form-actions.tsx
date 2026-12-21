"use client";

import { useActionState, useMemo, useState } from "react";
import { SearchIcon, SendIcon } from "lucide-react";
import { ActionButton, ActionDialog } from "@/components/action-forms";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms";
import { initialFormState } from "@/lib/forms";
import type { Answer, SnapshotField } from "../schemas";
import { assignForm, cancelAssignment, reviewForm, submitForm } from "../server/actions";

// ---------------------------------------------------------------------------
// Send a form
// ---------------------------------------------------------------------------
type StaffOption = { id: string; full_name: string; job_title: string | null };

export function AssignFormDialog({
  slug,
  forms,
  staff,
  fixedFormId,
  fixedStaffId,
  trigger,
}: {
  slug: string;
  forms: { id: string; name: string }[];
  staff: StaffOption[];
  fixedFormId?: string;
  fixedStaffId?: string;
  trigger?: React.ReactNode;
}) {
  const [formId, setFormId] = useState(fixedFormId ?? forms[0]?.id ?? "");
  const [chosen, setChosen] = useState<string[]>(fixedStaffId ? [fixedStaffId] : []);
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () => staff.filter((s) => s.full_name.toLowerCase().includes(query.trim().toLowerCase())),
    [staff, query],
  );
  return (
    <ActionDialog
      title="Send a form"
      description="They fill it in from the staff portal. You check the answers before anything is saved to their record."
      action={assignForm}
      hidden={{ slug, formId, employeeIds: chosen.join(",") }}
      submitLabel="Send"
      trigger={
        trigger ?? (
          <Button>
            <SendIcon /> Send a form
          </Button>
        )
      }
    >
      {(state) => (
        <>
          {fixedFormId ? null : (
            <Field label="Form" htmlFor="form-choice" error={state.fieldErrors?.formId}>
              <NativeSelect
                id="form-choice"
                value={formId}
                onChange={(e) => setFormId(e.target.value)}
              >
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          {fixedStaffId ? null : (
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Staff</legend>
              <div className="relative">
                <SearchIcon
                  className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <Input
                  aria-label="Find staff"
                  placeholder="Find staff"
                  className="pl-9"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{chosen.length} chosen</span>
                <button
                  type="button"
                  className="text-walnut font-semibold hover:underline"
                  onClick={() =>
                    setChosen((c) =>
                      shown.every((s) => c.includes(s.id))
                        ? c.filter((id) => !shown.some((s) => s.id === id))
                        : [...new Set([...c, ...shown.map((s) => s.id)])],
                    )
                  }
                >
                  {shown.length && shown.every((s) => chosen.includes(s.id))
                    ? "Clear these"
                    : "Choose all shown"}
                </button>
              </div>
              <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
                {shown.map((s) => (
                  <li key={s.id}>
                    <label className="hover:bg-subtle/60 flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={chosen.includes(s.id)}
                        onChange={(e) =>
                          setChosen((c) =>
                            e.target.checked ? [...c, s.id] : c.filter((x) => x !== s.id),
                          )
                        }
                        className="size-4 accent-[var(--brand-yellow)]"
                      />
                      <span className="min-w-0 flex-1 truncate">{s.full_name}</span>
                      {s.job_title ? (
                        <span className="text-muted-foreground truncate text-xs">
                          {s.job_title}
                        </span>
                      ) : null}
                    </label>
                  </li>
                ))}
                {shown.length === 0 ? (
                  <li className="text-muted-foreground px-3 py-3 text-sm">No staff match.</li>
                ) : null}
              </ul>
              {state.fieldErrors?.employeeIds ? (
                <p role="alert" className="text-destructive text-xs font-medium">
                  {state.fieldErrors.employeeIds}
                </p>
              ) : null}
            </fieldset>
          )}
          <Field label="Due date (optional)" htmlFor="dueDate">
            <Input id="dueDate" name="dueDate" type="date" />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------
export function ReviewButtons({
  slug,
  id,
  mapsToRecord,
}: {
  slug: string;
  id: string;
  mapsToRecord: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionButton
        action={reviewForm}
        hidden={{ slug, id, approve: "true" }}
        variant="default"
        size="default"
      >
        {mapsToRecord ? "Approve and save to their record" : "Approve"}
      </ActionButton>
      <ActionDialog
        title="Send it back"
        description="Say what needs changing. They see your note and can update their answers."
        action={reviewForm}
        hidden={{ slug, id, approve: "false" }}
        submitLabel="Send back"
        trigger={<Button variant="outline">Send back</Button>}
      >
        {(state) => (
          <Field label="Note for the staff member" htmlFor="note" error={state.fieldErrors?.note}>
            <Textarea id="note" name="note" rows={3} maxLength={500} />
          </Field>
        )}
      </ActionDialog>
    </div>
  );
}

export function WithdrawButton({ slug, id }: { slug: string; id: string }) {
  return (
    <ActionButton
      action={cancelAssignment}
      hidden={{ slug, id }}
      variant="ghost"
      confirm="Withdraw this form? Any answers are kept but it can't be filled in."
    >
      Withdraw
    </ActionButton>
  );
}

// ---------------------------------------------------------------------------
// Fill it in
// ---------------------------------------------------------------------------
export function FillForm({
  slug,
  id,
  fields,
  previous,
}: {
  slug: string;
  id: string;
  fields: SnapshotField[];
  /** Answers sent before (when the form was sent back). */
  previous: Record<string, Answer> | null;
}) {
  const [state, action] = useActionState(submitForm, initialFormState);
  return (
    <form action={action} noValidate className="grid gap-5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      {state.status === "error" ? <FormMessage state={state} /> : null}
      {fields.map((f) => (
        <Question
          key={f.id}
          field={f}
          error={state.fieldErrors?.[`f:${f.id}`]}
          value={state.values?.[`f:${f.id}`] ?? previous?.[f.id]}
        />
      ))}
      <div className="flex justify-end border-t pt-5">
        <SubmitButton pendingLabel="Sending…">Send answers</SubmitButton>
      </div>
    </form>
  );
}

function Question({
  field: f,
  error,
  value,
}: {
  field: SnapshotField;
  error?: string;
  value?: Answer;
}) {
  const name = `f:${f.id}`;
  const id = `q-${f.id}`;
  const label = `${f.label}${f.required ? "" : " (optional)"}`;
  const described = {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };
  const text = typeof value === "string" ? value : undefined;

  if (f.type === "single_choice" || f.type === "multi_choice" || f.type === "yes_no") {
    const options = f.type === "yes_no" ? ["Yes", "No"] : f.options;
    const multi = f.type === "multi_choice";
    const checked = (o: string) =>
      f.type === "yes_no"
        ? value === (o === "Yes") || text === (o === "Yes" ? "yes" : "no")
        : multi
          ? Array.isArray(value) && value.includes(o)
          : text === o;
    return (
      <fieldset className="grid gap-2" {...described}>
        <legend className="mb-1 text-sm font-medium">{label}</legend>
        {f.help ? <p className="text-muted-foreground -mt-1 text-xs">{f.help}</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o) => (
            <label
              key={o}
              className="has-[:checked]:border-primary has-[:checked]:bg-primary/5 flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm"
            >
              <input
                type={multi ? "checkbox" : "radio"}
                name={name}
                value={f.type === "yes_no" ? (o === "Yes" ? "yes" : "no") : o}
                defaultChecked={checked(o)}
                className="size-4 accent-[var(--brand-yellow)]"
              />
              {o}
            </label>
          ))}
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-destructive text-xs font-medium">
            {error}
          </p>
        ) : null}
      </fieldset>
    );
  }

  return (
    <Field label={label} htmlFor={id} hint={f.help ?? undefined} error={error}>
      {f.type === "long_text" ? (
        <Textarea
          id={id}
          name={name}
          rows={4}
          maxLength={4000}
          defaultValue={text}
          {...described}
        />
      ) : (
        <Input
          id={id}
          name={name}
          defaultValue={text}
          maxLength={300}
          type={
            f.type === "date"
              ? "date"
              : f.type === "email"
                ? "email"
                : f.type === "phone"
                  ? "tel"
                  : "text"
          }
          inputMode={f.type === "number" ? "decimal" : f.type === "phone" ? "tel" : undefined}
          autoComplete={f.type === "phone" ? "tel" : f.type === "email" ? "email" : undefined}
          {...described}
        />
      )}
    </Field>
  );
}
