"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton } from "@/components/forms";
import { initialFormState } from "@/lib/forms";
import { EMPLOYMENT_TYPES } from "@/lib/copy/staff";
import { saveOpening } from "../server/actions";

export type OpeningDraft = {
  id?: string;
  title: string;
  branchId: string | null;
  employmentType: string;
  location: string | null;
  salaryText: string | null;
  closingDate: string | null;
  description: string;
  askCoverLetter: boolean;
};

export function OpeningForm({
  slug,
  opening,
  branches,
  cancelHref,
}: {
  slug: string;
  opening: OpeningDraft;
  branches: { id: string; name: string }[];
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveOpening, initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate className="bg-surface grid gap-5 rounded-xl border p-5 sm:p-6">
      <input type="hidden" name="slug" value={slug} />
      {opening.id ? <input type="hidden" name="id" value={opening.id} /> : null}
      {state.status === "error" ? <FormMessage state={state} /> : null}
      <Field label="Job title" htmlFor="title" error={e.title}>
        <Input
          id="title"
          name="title"
          maxLength={120}
          defaultValue={v?.title ?? opening.title}
          placeholder="For example, Sales assistant"
          aria-invalid={Boolean(e.title)}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Type of work" htmlFor="employmentType">
          <NativeSelect
            id="employmentType"
            name="employmentType"
            defaultValue={v?.employmentType ?? opening.employmentType}
          >
            {Object.entries(EMPLOYMENT_TYPES).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {branches.length ? (
          <Field label="Branch (optional)" htmlFor="branchId">
            <NativeSelect
              id="branchId"
              name="branchId"
              defaultValue={v?.branchId ?? opening.branchId ?? ""}
            >
              <option value="">Not tied to a branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field
          label="Where the job is (optional)"
          htmlFor="location"
          hint="Shown to applicants, for example Ikeja, Lagos."
          error={e.location}
        >
          <Input
            id="location"
            name="location"
            maxLength={120}
            defaultValue={v?.location ?? opening.location ?? ""}
          />
        </Field>
        <Field
          label="Pay (optional)"
          htmlFor="salaryText"
          hint="Shown to applicants, for example ₦120,000 a month."
          error={e.salaryText}
        >
          <Input
            id="salaryText"
            name="salaryText"
            maxLength={120}
            defaultValue={v?.salaryText ?? opening.salaryText ?? ""}
          />
        </Field>
        <Field
          label="Closing date (optional)"
          htmlFor="closingDate"
          hint="The link stops taking applications after this day."
          error={e.closingDate}
        >
          <Input
            id="closingDate"
            name="closingDate"
            type="date"
            defaultValue={v?.closingDate ?? opening.closingDate ?? ""}
          />
        </Field>
      </div>
      <Field
        label="About the job"
        htmlFor="description"
        hint="What the job involves, who you're looking for and working hours."
        error={e.description}
      >
        <Textarea
          id="description"
          name="description"
          rows={10}
          maxLength={20000}
          defaultValue={v?.description ?? opening.description}
        />
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="askCoverLetter"
          defaultChecked={v ? v.askCoverLetter === "on" : opening.askCoverLetter}
          className="mt-0.5 size-4 accent-[var(--brand-yellow)]"
        />
        <span>
          Ask applicants why they want the job
          <span className="text-muted-foreground block text-xs">
            They can write a short message with their application.
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-2 border-t pt-5">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancel</Link>
        </Button>
        <SubmitButton pendingLabel="Saving…">
          {opening.id ? "Save changes" : "Save job opening"}
        </SubmitButton>
      </div>
    </form>
  );
}
