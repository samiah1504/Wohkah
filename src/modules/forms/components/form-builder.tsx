"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, LinkIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, errorProps } from "@/components/forms";
import { initialFormState } from "@/lib/forms";
import { FIELD_TYPES, MAP_TARGETS, type FormFieldType } from "@/lib/copy/forms";
import { saveForm } from "../server/actions";

export type BuilderField = {
  key: string;
  label: string;
  help: string;
  type: FormFieldType;
  required: boolean;
  options: string[];
  mapsTo: string | null;
};

let counter = 0;
const newKey = () => `field-${Date.now()}-${counter++}`;
const blankField = (): BuilderField => ({
  key: newKey(),
  label: "",
  help: "",
  type: "short_text",
  required: false,
  options: [],
  mapsTo: null,
});

/** Build or edit a form: its questions, and which answers save to the staff record. */
export function FormBuilder({
  slug,
  form,
  cancelHref,
}: {
  slug: string;
  form: {
    id?: string;
    name: string;
    description: string | null;
    isPrivate: boolean;
    starterKey?: string | null;
    fields: Omit<BuilderField, "key">[];
  };
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveForm, initialFormState);
  const [fields, setFields] = useState<BuilderField[]>(() =>
    form.fields.length ? form.fields.map((f) => ({ ...f, key: newKey() })) : [blankField()],
  );
  const [isPrivate, setIsPrivate] = useState(form.isPrivate);
  const v = state.values ?? {};
  const savesPrivate = fields.some((f) => f.mapsTo && MAP_TARGETS[f.mapsTo]?.private);

  const update = (key: string, patch: Partial<BuilderField>) =>
    setFields((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (index: number, by: -1 | 1) =>
    setFields((xs) => {
      const next = [...xs];
      const [it] = next.splice(index, 1);
      next.splice(index + by, 0, it!);
      return next;
    });

  const payload = JSON.stringify(
    fields.map(({ key: _key, ...f }) => ({
      ...f,
      help: f.help.trim() || null,
      options: FIELD_TYPES[f.type].hasOptions ? f.options.map((o) => o.trim()).filter(Boolean) : [],
    })),
  );
  const used = new Set(fields.map((f) => f.mapsTo).filter(Boolean));

  return (
    <form action={action} noValidate className="grid gap-6">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={form.id ?? ""} />
      <input type="hidden" name="starterKey" value={form.starterKey ?? ""} />
      <input type="hidden" name="fields" value={payload} />
      <input type="hidden" name="isPrivate" value={isPrivate || savesPrivate ? "true" : "false"} />
      {state.status === "error" ? <FormMessage state={state} /> : null}
      {state.fieldErrors?.fields ? (
        <p role="alert" className="text-destructive text-sm font-medium">
          {state.fieldErrors.fields}
        </p>
      ) : null}

      <div className="bg-surface grid gap-4 rounded-xl border p-5">
        <Field label="Form name" htmlFor="name" error={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            defaultValue={v.name ?? form.name}
            placeholder="For example: Guarantor details"
            {...errorProps(state, "name")}
          />
        </Field>
        <Field
          label="Introduction (optional)"
          htmlFor="description"
          hint="Shown to staff above the questions."
        >
          <Textarea
            id="description"
            name="description"
            rows={2}
            maxLength={1000}
            defaultValue={v.description ?? form.description ?? ""}
          />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={isPrivate || savesPrivate}
            disabled={savesPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="mt-0.5 size-4 accent-[var(--brand-yellow)]"
          />
          <span>
            <span className="font-medium">Private answers</span>
            <span className="text-muted-foreground block text-xs">
              {savesPrivate
                ? "This form saves private details, so only people who can see private staff details can read the answers."
                : "Only people who can see private staff details can read the answers. Untick for everyday forms such as uniform sizes, so line managers can check them."}
            </span>
          </span>
        </label>
      </div>

      <section aria-labelledby="questions" className="grid gap-3">
        <h2 id="questions" className="font-heading text-walnut text-lg font-bold">
          Questions
        </h2>
        <ol className="grid gap-3">
          {fields.map((f, index) => (
            <FieldEditor
              key={f.key}
              field={f}
              index={index}
              count={fields.length}
              usedTargets={used}
              onChange={(patch) => update(f.key, patch)}
              onMove={(by) => move(index, by)}
              onRemove={() => setFields((xs) => xs.filter((x) => x.key !== f.key))}
            />
          ))}
        </ol>
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setFields((xs) => [...xs, blankField()])}
            disabled={fields.length >= 60}
          >
            <PlusIcon /> Add question
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
        <Button asChild variant="ghost">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
        <SubmitButton pendingLabel="Saving…">Save form</SubmitButton>
      </div>
    </form>
  );
}

function FieldEditor({
  field,
  index,
  count,
  usedTargets,
  onChange,
  onMove,
  onRemove,
}: {
  field: BuilderField;
  index: number;
  count: number;
  usedTargets: Set<string | null>;
  onChange: (patch: Partial<BuilderField>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const target = field.mapsTo ? MAP_TARGETS[field.mapsTo] : null;
  return (
    <li className="bg-surface grid gap-4 rounded-xl border p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span
          className="bg-sand text-walnut mt-7 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums"
          aria-hidden
        >
          {index + 1}
        </span>
        <div className="grid min-w-0 flex-1 gap-4">
          <Field label={`Question ${index + 1}`} htmlFor={`${id}-label`}>
            <Input
              id={`${id}-label`}
              value={field.label}
              maxLength={200}
              onChange={(e) => onChange({ label: e.target.value })}
              placeholder="What do you want to ask?"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Answer type"
              htmlFor={`${id}-type`}
              hint={target ? "Set by the staff record field." : undefined}
            >
              <NativeSelect
                id={`${id}-type`}
                value={field.type}
                disabled={Boolean(target)}
                onChange={(e) => {
                  const type = e.target.value as FormFieldType;
                  onChange({
                    type,
                    options:
                      FIELD_TYPES[type].hasOptions && field.options.length < 2
                        ? ["Option 1", "Option 2"]
                        : field.options,
                  });
                }}
              >
                {(Object.keys(FIELD_TYPES) as FormFieldType[]).map((t) => (
                  <option key={t} value={t}>
                    {FIELD_TYPES[t].label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field
              label="Save the answer to their record"
              htmlFor={`${id}-maps`}
              hint="Copied in when you approve the answers."
            >
              <NativeSelect
                id={`${id}-maps`}
                value={field.mapsTo ?? ""}
                onChange={(e) => {
                  const key = e.target.value || null;
                  const t = key ? MAP_TARGETS[key]! : null;
                  onChange(
                    t
                      ? {
                          mapsTo: key,
                          type: t.type,
                          options: t.options ?? [],
                          label: field.label || t.label,
                        }
                      : { mapsTo: null },
                  );
                }}
              >
                <option value="">Don&apos;t save (keep with the form)</option>
                {Object.entries(MAP_TARGETS).map(([key, t]) => (
                  <option
                    key={key}
                    value={key}
                    disabled={key !== field.mapsTo && usedTargets.has(key)}
                  >
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          {FIELD_TYPES[field.type].hasOptions ? (
            <Field
              label="Choices (one per line)"
              htmlFor={`${id}-options`}
              hint={
                target?.options
                  ? "These choices match the staff record and can't be changed."
                  : undefined
              }
            >
              <Textarea
                id={`${id}-options`}
                rows={Math.min(8, Math.max(3, field.options.length + 1))}
                value={field.options.join("\n")}
                readOnly={Boolean(target?.options)}
                onChange={(e) => onChange({ options: e.target.value.split("\n").slice(0, 30) })}
              />
            </Field>
          ) : null}
          <Field label="Help text (optional)" htmlFor={`${id}-help`}>
            <Input
              id={`${id}-help`}
              value={field.help}
              maxLength={500}
              onChange={(e) => onChange({ help: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={field.required}
                onChange={(e) => onChange({ required: e.target.checked })}
                className="size-4 accent-[var(--brand-yellow)]"
              />
              Must be answered
            </label>
            {target ? (
              <span className="text-walnut inline-flex items-center gap-1.5 text-xs font-semibold">
                <LinkIcon className="size-3.5" aria-hidden /> Saves to {target.label.toLowerCase()}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-1 pt-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Move question ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUpIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Move question ${index + 1} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDownIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove question ${index + 1}`}
            disabled={count === 1}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        </div>
      </div>
    </li>
  );
}
