"use client";

import { useActionState } from "react";
import { ClockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ActionDialog } from "@/components/action-forms";
import { FormMessage, SubmitButton, errorProps, useSuccessToast } from "@/components/forms";
import { initialFormState } from "@/lib/forms";
import { recordManually, saveAttendanceSettings } from "../server/actions";

export function ManualRecordDialog({
  slug,
  staff,
  date,
  employeeId,
}: {
  slug: string;
  staff: { id: string; name: string }[];
  date: string;
  employeeId?: string;
}) {
  return (
    <ActionDialog
      title="Record attendance by hand"
      description="For someone who couldn't clock in, for example because their phone was broken. The record is marked as recorded by hand."
      action={recordManually}
      hidden={{ slug }}
      submitLabel="Record"
      trigger={
        <Button variant={employeeId ? "ghost" : "outline"} size={employeeId ? "sm" : "default"}>
          <ClockIcon /> {employeeId ? "Record by hand" : "Record attendance by hand"}
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field
            label="Staff member"
            htmlFor="manual-employee"
            error={state.fieldErrors?.employeeId}
          >
            <NativeSelect
              id="manual-employee"
              name="employeeId"
              defaultValue={state.values?.employeeId ?? employeeId ?? ""}
              {...errorProps(state, "employeeId")}
            >
              <option value="">Choose…</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Day" htmlFor="manual-date" error={state.fieldErrors?.date}>
              <Input
                id="manual-date"
                name="date"
                type="date"
                max={date}
                defaultValue={state.values?.date ?? date}
                {...errorProps(state, "date")}
              />
            </Field>
            <Field label="Clock in" htmlFor="manual-in" error={state.fieldErrors?.clockIn}>
              <Input
                id="manual-in"
                name="clockIn"
                type="time"
                defaultValue={state.values?.clockIn ?? "08:00"}
                {...errorProps(state, "clockIn")}
              />
            </Field>
            <Field
              label="Clock out"
              htmlFor="manual-out"
              hint="Leave empty if still at work"
              error={state.fieldErrors?.clockOut}
            >
              <Input
                id="manual-out"
                name="clockOut"
                type="time"
                defaultValue={state.values?.clockOut ?? ""}
                {...errorProps(state, "clockOut")}
              />
            </Field>
          </div>
          <Field label="Reason" htmlFor="manual-note" error={state.fieldErrors?.note}>
            <Textarea
              id="manual-note"
              name="note"
              rows={2}
              maxLength={500}
              defaultValue={state.values?.note ?? ""}
              placeholder="e.g. Phone broken, confirmed at the shop"
              {...errorProps(state, "note")}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function AttendanceSettingsForm({
  slug,
  requirePhoto,
  maxAccuracyM,
  graceMinutes,
}: {
  slug: string;
  requirePhoto: boolean;
  maxAccuracyM: number;
  /** Shown on Starter and above, where late arrivals are flagged. */
  graceMinutes: number | null;
}) {
  const [state, action] = useActionState(saveAttendanceSettings, initialFormState);
  useSuccessToast(state);
  return (
    <form action={action} className="grid max-w-xl gap-5" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <FormMessage state={state} />
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="requirePhoto"
          defaultChecked={state.values ? state.values.requirePhoto === "on" : requirePhoto}
          className="mt-1 size-4"
        />
        <span className="grid gap-1">
          <span className="text-sm font-medium">Ask for a photo when staff clock in and out</span>
          <span className="text-muted-foreground text-xs">
            Staff take a photo with their phone&apos;s front camera. Photos are private: only the
            staff member and people allowed to see attendance can open them. Tell your staff before
            you switch this on.
          </span>
        </span>
      </label>
      <Field
        label="Location accuracy needed (metres)"
        htmlFor="maxAccuracyM"
        hint="Phones report how sure they are of their position. Readings less accurate than this are refused, and the staff member is asked to try again. 100 m suits most places."
        error={state.fieldErrors?.maxAccuracyM}
      >
        <Input
          id="maxAccuracyM"
          name="maxAccuracyM"
          type="number"
          min={20}
          max={500}
          className="max-w-32"
          defaultValue={state.values?.maxAccuracyM ?? maxAccuracyM}
          {...errorProps(state, "maxAccuracyM")}
        />
      </Field>
      {graceMinutes !== null ? (
        <Field
          label="Minutes before someone counts as late"
          htmlFor="lateGraceMinutes"
          hint="Arriving within this many minutes of their start time, or leaving this close to their end time, isn't flagged."
          error={state.fieldErrors?.lateGraceMinutes}
        >
          <Input
            id="lateGraceMinutes"
            name="lateGraceMinutes"
            type="number"
            min={0}
            max={120}
            className="max-w-32"
            defaultValue={state.values?.lateGraceMinutes ?? graceMinutes}
            {...errorProps(state, "lateGraceMinutes")}
          />
        </Field>
      ) : null}
      <div>
        <SubmitButton>Save settings</SubmitButton>
      </div>
    </form>
  );
}
