"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, errorProps } from "@/components/forms";
import { initialFormState } from "@/lib/forms";
import {
  SETUP_ITEM_KIND,
  SETUP_ITEM_OWNER,
  describeOffset,
  type SetupItemOwner,
} from "@/lib/copy/setup";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/copy/staff";
import { saveSetupTemplate } from "../server/actions";

type Kind = keyof typeof SETUP_ITEM_KIND;
export type EditableItem = {
  key: string;
  title: string;
  details: string;
  owner: SetupItemOwner;
  kind: Kind;
  dueOffsetDays: number | null;
  documentCategory: DocumentCategory | null;
  formId: string | null;
  required: boolean;
};

let counter = 0;
const newKey = () => `item-${Date.now()}-${counter++}`;

const blankItem = (): EditableItem => ({
  key: newKey(),
  title: "",
  details: "",
  owner: "manager",
  kind: "task",
  dueOffsetDays: 0,
  documentCategory: null,
  formId: null,
  required: true,
});

/** Edit a checklist: its name and the items copied into each new setup. */
export function SetupTemplateEditor({
  slug,
  template,
  forms,
  cancelHref,
}: {
  slug: string;
  /** The business's forms, for "Fill in a form" items. */
  forms: { id: string; name: string }[];
  template: {
    id?: string;
    name: string;
    description: string | null;
    items: Omit<EditableItem, "key">[];
  };
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveSetupTemplate, initialFormState);
  const [items, setItems] = useState<EditableItem[]>(() =>
    template.items.length ? template.items.map((i) => ({ ...i, key: newKey() })) : [blankItem()],
  );
  const v = state.values ?? {};

  const update = (key: string, patch: Partial<EditableItem>) =>
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (index: number, by: -1 | 1) =>
    setItems((xs) => {
      const next = [...xs];
      const [it] = next.splice(index, 1);
      next.splice(index + by, 0, it!);
      return next;
    });

  const payload = JSON.stringify(
    items.map(({ key: _key, ...i }) => ({
      ...i,
      details: i.details.trim() || null,
      owner: i.kind === "task" ? i.owner : "staff",
      documentCategory: i.kind === "document" ? (i.documentCategory ?? "other") : null,
      formId: i.kind === "form" ? i.formId : null,
    })),
  );

  return (
    <form action={action} noValidate className="grid gap-6">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={template.id ?? ""} />
      <input type="hidden" name="items" value={payload} />
      {state.status === "error" ? <FormMessage state={state} /> : null}

      <div className="bg-surface grid gap-4 rounded-xl border p-5">
        <Field label="Checklist name" htmlFor="name" error={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            defaultValue={v.name ?? template.name}
            placeholder="For example: Shop staff"
            {...errorProps(state, "name")}
          />
        </Field>
        <Field
          label="Who it's for (optional)"
          htmlFor="description"
          error={state.fieldErrors?.description}
        >
          <Input
            id="description"
            name="description"
            defaultValue={v.description ?? template.description ?? ""}
            placeholder="For example: cashiers and shop attendants"
          />
        </Field>
      </div>

      <section aria-labelledby="items-heading" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="items-heading" className="font-heading text-walnut text-lg font-bold">
              Checklist items
            </h2>
            <p className="text-muted-foreground text-sm">
              Due dates count from the staff member&apos;s first day.
            </p>
          </div>
        </div>
        {state.fieldErrors?.items ? (
          <p role="alert" className="text-destructive text-sm font-medium">
            {state.fieldErrors.items}
          </p>
        ) : null}
        <ol className="grid gap-3">
          {items.map((item, index) => (
            <ItemEditor
              key={item.key}
              item={item}
              index={index}
              count={items.length}
              forms={forms}
              onChange={(patch) => update(item.key, patch)}
              onMove={(by) => move(index, by)}
              onRemove={() => setItems((xs) => xs.filter((x) => x.key !== item.key))}
            />
          ))}
        </ol>
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setItems((xs) => [...xs, blankItem()])}
            disabled={items.length >= 60}
          >
            <PlusIcon /> Add item
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
        <Button asChild variant="ghost">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
        <SubmitButton pendingLabel="Saving…">Save checklist</SubmitButton>
      </div>
    </form>
  );
}

function ItemEditor({
  item,
  index,
  count,
  forms,
  onChange,
  onMove,
  onRemove,
}: {
  item: EditableItem;
  index: number;
  count: number;
  forms: { id: string; name: string }[];
  onChange: (patch: Partial<EditableItem>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const hasDue = item.dueOffsetDays !== null;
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
          <Field label={`Item ${index + 1}`} htmlFor={`${id}-title`}>
            <Input
              id={`${id}-title`}
              value={item.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="What needs to happen?"
              maxLength={150}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor={`${id}-kind`} hint={SETUP_ITEM_KIND[item.kind].hint}>
              <NativeSelect
                id={`${id}-kind`}
                value={item.kind}
                onChange={(e) => {
                  const kind = e.target.value as Kind;
                  onChange({
                    kind,
                    owner: kind === "task" ? item.owner : "staff",
                    documentCategory:
                      kind === "document" ? (item.documentCategory ?? "id_document") : null,
                    formId: kind === "form" ? (item.formId ?? forms[0]?.id ?? null) : null,
                  });
                }}
              >
                {(Object.keys(SETUP_ITEM_KIND) as Kind[]).map((k) => (
                  <option key={k} value={k} disabled={k === "form" && forms.length === 0}>
                    {SETUP_ITEM_KIND[k].label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {item.kind === "task" ? (
              <Field label="Who does it" htmlFor={`${id}-owner`}>
                <NativeSelect
                  id={`${id}-owner`}
                  value={item.owner}
                  onChange={(e) => onChange({ owner: e.target.value as SetupItemOwner })}
                >
                  {(Object.keys(SETUP_ITEM_OWNER) as SetupItemOwner[]).map((o) => (
                    <option key={o} value={o}>
                      {SETUP_ITEM_OWNER[o]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : item.kind === "document" ? (
              <Field label="Kind of document" htmlFor={`${id}-category`}>
                <NativeSelect
                  id={`${id}-category`}
                  value={item.documentCategory ?? "other"}
                  onChange={(e) =>
                    onChange({ documentCategory: e.target.value as DocumentCategory })
                  }
                >
                  {(Object.keys(DOCUMENT_CATEGORIES) as DocumentCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {DOCUMENT_CATEGORIES[c]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : item.kind === "form" ? (
              <Field label="Which form" htmlFor={`${id}-form`}>
                <NativeSelect
                  id={`${id}-form`}
                  value={item.formId ?? ""}
                  onChange={(e) => onChange({ formId: e.target.value || null })}
                >
                  {forms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : (
              <p className="text-muted-foreground self-end pb-2 text-sm">
                Done by the new staff member.
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="grid gap-1.5">
              <legend className="mb-1.5 text-sm font-medium">Due</legend>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={hasDue}
                    onChange={(e) => onChange({ dueOffsetDays: e.target.checked ? 0 : null })}
                    className="size-4 accent-[var(--brand-yellow)]"
                  />
                  Has a due date
                </label>
                {hasDue ? (
                  <Input
                    type="number"
                    inputMode="numeric"
                    aria-label="Days after their first day (use a minus number for before)"
                    className="w-24"
                    min={-60}
                    max={365}
                    value={item.dueOffsetDays ?? 0}
                    onChange={(e) =>
                      onChange({
                        dueOffsetDays: Math.max(-60, Math.min(365, Number(e.target.value) || 0)),
                      })
                    }
                  />
                ) : null}
              </div>
              <p className="text-muted-foreground text-xs">{describeOffset(item.dueOffsetDays)}</p>
            </fieldset>
            <label className="flex items-center gap-2 self-center text-sm">
              <input
                type="checkbox"
                checked={item.required}
                onChange={(e) => onChange({ required: e.target.checked })}
                className="size-4 accent-[var(--brand-yellow)]"
              />
              Must be done before the setup is complete
            </label>
          </div>
          <Field label="Notes (optional)" htmlFor={`${id}-details`}>
            <Textarea
              id={`${id}-details`}
              rows={2}
              value={item.details}
              onChange={(e) => onChange({ details: e.target.value })}
              maxLength={1000}
            />
          </Field>
        </div>
        <div className="flex shrink-0 flex-col gap-1 pt-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Move item ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUpIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Move item ${index + 1} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDownIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove item ${index + 1}`}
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
