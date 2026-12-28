"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Field, Input, NativeSelect } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, errorProps, useSuccessToast } from "@/components/forms";
import { initialFormState, type FormState } from "@/lib/forms";
import { createRun, saveSalarySettings } from "../server/actions";

export function PrepareRunForm({
  slug,
  period,
  branches,
  wholeBusiness,
}: {
  slug: string;
  period: string;
  /** Branches that can still be prepared separately (Growth). Empty: whole business only. */
  branches: { id: string; name: string }[];
  wholeBusiness: boolean;
}) {
  // Toast as soon as the action returns: on success this form is replaced by the prepared salaries.
  const [state, action] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await createRun(prev, data);
    if (result.status === "success" && result.message) toast.success(result.message);
    return result;
  }, initialFormState);
  return (
    <form action={action} className="grid gap-3" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="period" value={period.slice(0, 7)} />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-end gap-3">
        {branches.length ? (
          <label className="grid gap-1 text-sm">
            For
            <NativeSelect name="branchId" defaultValue={wholeBusiness ? "" : branches[0]!.id}>
              {wholeBusiness ? <option value="">The whole business</option> : null}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} branch only
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : null}
        <SubmitButton>Prepare salaries</SubmitButton>
      </div>
    </form>
  );
}

export function SalarySettingsForm({
  slug,
  payDay,
  advanced,
  requireSecondApproval,
  deductUnpaidLeave,
  latenessNaira,
}: {
  slug: string;
  payDay: number | null;
  advanced: boolean;
  requireSecondApproval: boolean;
  deductUnpaidLeave: boolean;
  latenessNaira: string;
}) {
  const [state, action] = useActionState(saveSalarySettings, initialFormState);
  useSuccessToast(state);
  const checked = (name: string, fallback: boolean) =>
    state.values ? state.values[name] === "on" : fallback;
  return (
    <form action={action} className="grid max-w-xl gap-5" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <FormMessage state={state} />
      <Field
        label="Pay day"
        htmlFor="payDay"
        hint="The day of the month you usually pay salaries (optional). Shown on the monthly salaries page."
        error={state.fieldErrors?.payDay}
      >
        <Input
          id="payDay"
          name="payDay"
          inputMode="numeric"
          className="max-w-24"
          defaultValue={state.values?.payDay ?? payDay ?? ""}
          {...errorProps(state, "payDay")}
        />
      </Field>
      {advanced ? (
        <>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="requireSecondApproval"
              defaultChecked={checked("requireSecondApproval", requireSecondApproval)}
              className="mt-1 size-4"
            />
            <span className="grid gap-1">
              <span className="text-sm font-medium">Salaries need two approvals</span>
              <span className="text-muted-foreground text-xs">
                A second person with approval access must also approve before salaries are locked.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="deductUnpaidLeave"
              defaultChecked={checked("deductUnpaidLeave", deductUnpaidLeave)}
              className="mt-1 size-4"
            />
            <span className="grid gap-1">
              <span className="text-sm font-medium">Deduct approved unpaid leave</span>
              <span className="text-muted-foreground text-xs">
                For leave types marked unpaid: a day&apos;s pay (monthly pay ÷ the person&apos;s
                working days that month) is deducted for each day.
              </span>
            </span>
          </label>
          <Field
            label="Deduction for each late arrival (₦)"
            htmlFor="lateness"
            hint="Taken from salary for each day marked late in attendance. Use 0 for none. Tell your staff before you use this."
            error={state.fieldErrors?.lateness}
          >
            <Input
              id="lateness"
              name="lateness"
              inputMode="decimal"
              className="max-w-40"
              defaultValue={state.values?.lateness ?? latenessNaira}
              {...errorProps(state, "lateness")}
            />
          </Field>
        </>
      ) : (
        <>
          <input type="hidden" name="deductUnpaidLeave" value="on" />
        </>
      )}
      <div>
        <SubmitButton>Save settings</SubmitButton>
      </div>
    </form>
  );
}
