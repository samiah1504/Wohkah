"use client";

import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { PhoneInput } from "@/components/phone-input";
import type { FormState } from "@/lib/forms";
import { HIRING_COPY } from "@/lib/copy/recruitment";
import { applyForJob, prepareApplicationCv } from "../server/apply";
import { CvForm } from "./cv-form";

/** Name, email address and phone number, used by both application forms. */
export function PersonFields({
  state,
  emailRequired,
}: {
  state: FormState;
  emailRequired: boolean;
}) {
  const v = state.values ?? {};
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="firstName" error={state.fieldErrors?.firstName}>
          <Input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            defaultValue={v.firstName}
            aria-invalid={Boolean(state.fieldErrors?.firstName)}
          />
        </Field>
        <Field label="Last name" htmlFor="lastName" error={state.fieldErrors?.lastName}>
          <Input
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            defaultValue={v.lastName}
            aria-invalid={Boolean(state.fieldErrors?.lastName)}
          />
        </Field>
      </div>
      <Field
        label={emailRequired ? "Email address" : "Email address (optional)"}
        htmlFor="email"
        error={state.fieldErrors?.email}
      >
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={v.email}
          aria-invalid={Boolean(state.fieldErrors?.email)}
        />
      </Field>
      <Field label="Phone number (optional)" htmlFor="phone" error={state.fieldErrors?.phone}>
        <PhoneInput
          defaultValue={v.phone}
          defaultCountry={v.phoneCountry}
          invalid={Boolean(state.fieldErrors?.phone)}
        />
      </Field>
    </>
  );
}

export function ApplyForm({ token, askCoverLetter }: { token: string; askCoverLetter: boolean }) {
  return (
    <CvForm
      action={applyForJob}
      prepare={(file) => prepareApplicationCv({ token, ...file })}
      hidden={{ token }}
      submitLabel="Send application"
      cvLabel="Your CV (optional)"
    >
      {(state) => (
        <>
          <PersonFields state={state} emailRequired />
          {askCoverLetter ? (
            <Field
              label="Why do you want this job? (optional)"
              htmlFor="coverLetter"
              error={state.fieldErrors?.coverLetter}
            >
              <Textarea
                id="coverLetter"
                name="coverLetter"
                rows={5}
                maxLength={6000}
                defaultValue={state.values?.coverLetter}
              />
            </Field>
          ) : null}
          {/* Honeypot for bots: hidden from people and screen readers. */}
          <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
            <label>
              Website
              <input type="text" name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <div className="grid gap-1.5">
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                name="consent"
                className="mt-0.5 size-4 shrink-0 accent-[var(--brand-yellow)]"
                aria-invalid={Boolean(state.fieldErrors?.consent)}
              />
              <span>{HIRING_COPY.consent}</span>
            </label>
            {state.fieldErrors?.consent ? (
              <p role="alert" className="text-destructive text-xs font-medium">
                {state.fieldErrors.consent}
              </p>
            ) : null}
          </div>
        </>
      )}
    </CvForm>
  );
}
