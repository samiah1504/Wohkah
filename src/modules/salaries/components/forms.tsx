"use client";

import { BanknoteIcon, MinusCircleIcon, PencilIcon, PlusIcon, WalletIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ActionDialog } from "@/components/action-forms";
import { errorProps } from "@/components/forms";
import { formatNaira } from "../lib";
import {
  addAdjustment,
  addAdvance,
  recordPayment,
  saveSalaryItem,
  setSalary,
  voidPayment,
} from "../server/actions";

type Item = { id: string; name: string; kind: "earning" | "deduction"; statutory: string | null };
type Staff = { id: string; name: string };

const amountValue = (kobo?: number) => (kobo ? (kobo / 100).toFixed(2).replace(/\.00$/, "") : "");

export function SetSalaryDialog({
  slug,
  employee,
  items,
  current,
  month,
}: {
  slug: string;
  employee: Staff;
  items: Item[];
  current?: Map<string, number>;
  month: string;
}) {
  const earnings = items.filter((i) => i.kind === "earning");
  const deductions = items.filter((i) => i.kind === "deduction");
  const fields = (
    list: Item[],
    state: Parameters<Parameters<typeof ActionDialog>[0]["children"]>[0],
  ) =>
    list.map((i) => {
      const key = `item:${i.id}`;
      return (
        <Field
          key={i.id}
          label={i.name}
          htmlFor={`salary-${i.id}`}
          error={state.fieldErrors?.[key]}
        >
          <Input
            id={`salary-${i.id}`}
            name={key}
            inputMode="decimal"
            placeholder="₦0"
            defaultValue={state.values?.[key] ?? amountValue(current?.get(i.id))}
            {...errorProps(state, key)}
          />
        </Field>
      );
    });
  return (
    <ActionDialog
      title={`${employee.name}'s salary`}
      description="Monthly amounts in naira. Leave an amount empty if it doesn't apply. The new salary applies from the month you choose; months already approved don't change."
      action={setSalary}
      hidden={{ slug, employeeId: employee.id }}
      submitLabel="Save salary"
      trigger={
        <Button
          variant={current ? "ghost" : "outline"}
          size="sm"
          aria-label={`Set ${employee.name}'s salary`}
        >
          {current ? <PencilIcon /> : <PlusIcon />} {current ? "Change" : "Set salary"}
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field label="From" htmlFor="salary-from" error={state.fieldErrors?.from}>
            <Input
              id="salary-from"
              name="from"
              type="month"
              className="max-w-48"
              defaultValue={state.values?.from ?? month.slice(0, 7)}
              {...errorProps(state, "from")}
            />
          </Field>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold">Pay</legend>
            {fields(earnings, state)}
          </fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-1 text-sm font-semibold">Deductions</legend>
            <p className="text-muted-foreground text-xs sm:col-span-2">
              WOHKAH doesn&apos;t calculate PAYE, pension or NHF yet. Enter the amounts you already
              use and check them with your accountant.
            </p>
            {fields(deductions, state)}
          </fieldset>
          <Field
            label="Note"
            htmlFor="salary-note"
            hint="Optional, for example Pay rise after review"
          >
            <Input
              id="salary-note"
              name="note"
              maxLength={300}
              defaultValue={state.values?.note ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function RecordPaymentDialog({
  slug,
  runId,
  employee,
  net,
  today,
}: {
  slug: string;
  runId: string;
  employee: Staff;
  net: number;
  today: string;
}) {
  return (
    <ActionDialog
      title={`Record ${employee.name}'s payment`}
      description={`Record ${formatNaira(net)} as paid. WOHKAH doesn't send money: pay from your own bank or in cash first.`}
      action={recordPayment}
      hidden={{ slug, runId, employeeId: employee.id }}
      submitLabel="Record payment"
      trigger={
        <Button variant="outline" size="sm" aria-label={`Record payment for ${employee.name}`}>
          <BanknoteIcon /> Mark paid
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date paid" htmlFor="pay-date" error={state.fieldErrors?.paidOn}>
              <Input
                id="pay-date"
                name="paidOn"
                type="date"
                max={today}
                defaultValue={state.values?.paidOn ?? today}
                {...errorProps(state, "paidOn")}
              />
            </Field>
            <Field label="How you paid" htmlFor="pay-method" error={state.fieldErrors?.method}>
              <NativeSelect
                id="pay-method"
                name="method"
                defaultValue={state.values?.method ?? "bank_transfer"}
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </NativeSelect>
            </Field>
          </div>
          <Field
            label="Reference"
            htmlFor="pay-ref"
            hint="Optional, for example the transfer reference"
          >
            <Input
              id="pay-ref"
              name="reference"
              maxLength={100}
              defaultValue={state.values?.reference ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function VoidPaymentDialog({ slug, id, name }: { slug: string; id: string; name: string }) {
  return (
    <ActionDialog
      title={`Remove ${name}'s payment record?`}
      description="Use this if the payment was recorded by mistake. The record is kept in the history with your reason."
      action={voidPayment}
      hidden={{ slug, id }}
      submitLabel="Remove record"
      trigger={
        <Button variant="ghost" size="sm">
          Undo
        </Button>
      }
    >
      {(state) => (
        <Field label="Reason" htmlFor="void-reason" error={state.fieldErrors?.reason}>
          <Textarea
            id="void-reason"
            name="reason"
            rows={2}
            maxLength={300}
            defaultValue={state.values?.reason ?? ""}
            {...errorProps(state, "reason")}
          />
        </Field>
      )}
    </ActionDialog>
  );
}

function StaffSelect({
  state,
  staff,
}: {
  state: { fieldErrors?: Record<string, string>; values?: Record<string, string> };
  staff: Staff[];
}) {
  return (
    <Field label="Staff member" htmlFor="adj-employee" error={state.fieldErrors?.employeeId}>
      <NativeSelect
        id="adj-employee"
        name="employeeId"
        defaultValue={state.values?.employeeId ?? ""}
      >
        <option value="">Choose…</option>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function AdjustmentDialog({
  slug,
  staff,
  month,
  kind,
}: {
  slug: string;
  staff: Staff[];
  month: string;
  kind: "earning" | "deduction";
}) {
  const bonus = kind === "earning";
  return (
    <ActionDialog
      title={bonus ? "Add a bonus or one-off payment" : "Add a one-off deduction"}
      description="It's added to that month's salary only."
      action={addAdjustment}
      hidden={{ slug, kind }}
      submitLabel="Add"
      trigger={
        <Button variant={bonus ? "default" : "outline"}>
          {bonus ? <PlusIcon /> : <MinusCircleIcon />} {bonus ? "Add bonus" : "Add deduction"}
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <StaffSelect state={state} staff={staff} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Description" htmlFor="adj-label" error={state.fieldErrors?.label}>
              <Input
                id="adj-label"
                name="label"
                maxLength={60}
                placeholder={bonus ? "e.g. Sales bonus" : "e.g. Damaged stock"}
                defaultValue={state.values?.label ?? ""}
                {...errorProps(state, "label")}
              />
            </Field>
            <Field label="Amount (₦)" htmlFor="adj-amount" error={state.fieldErrors?.amount}>
              <Input
                id="adj-amount"
                name="amount"
                inputMode="decimal"
                defaultValue={state.values?.amount ?? ""}
                {...errorProps(state, "amount")}
              />
            </Field>
          </div>
          <Field label="Month" htmlFor="adj-month" error={state.fieldErrors?.period}>
            <Input
              id="adj-month"
              name="period"
              type="month"
              className="max-w-48"
              defaultValue={state.values?.period ?? month.slice(0, 7)}
            />
          </Field>
          <Field label="Note" htmlFor="adj-note" hint="Optional, shown on the salary slip">
            <Input
              id="adj-note"
              name="note"
              maxLength={300}
              defaultValue={state.values?.note ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function AdvanceDialog({
  slug,
  staff,
  month,
  today,
}: {
  slug: string;
  staff: Staff[];
  month: string;
  today: string;
}) {
  return (
    <ActionDialog
      title="Record a salary advance"
      description="Money you've given a staff member before payday. The repayment is taken from each month's salary until it's repaid."
      action={addAdvance}
      hidden={{ slug }}
      submitLabel="Record advance"
      trigger={
        <Button variant="outline">
          <WalletIcon /> Record advance
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <StaffSelect state={state} staff={staff} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Advance (₦)" htmlFor="adv-amount" error={state.fieldErrors?.amount}>
              <Input
                id="adv-amount"
                name="amount"
                inputMode="decimal"
                defaultValue={state.values?.amount ?? ""}
                {...errorProps(state, "amount")}
              />
            </Field>
            <Field
              label="Repaid each month (₦)"
              htmlFor="adv-monthly"
              error={state.fieldErrors?.monthly}
            >
              <Input
                id="adv-monthly"
                name="monthly"
                inputMode="decimal"
                defaultValue={state.values?.monthly ?? ""}
                {...errorProps(state, "monthly")}
              />
            </Field>
            <Field label="Date given" htmlFor="adv-given" error={state.fieldErrors?.givenOn}>
              <Input
                id="adv-given"
                name="givenOn"
                type="date"
                max={today}
                defaultValue={state.values?.givenOn ?? today}
              />
            </Field>
            <Field
              label="First repayment month"
              htmlFor="adv-first"
              error={state.fieldErrors?.firstPeriod}
            >
              <Input
                id="adv-first"
                name="firstPeriod"
                type="month"
                defaultValue={state.values?.firstPeriod ?? month.slice(0, 7)}
              />
            </Field>
          </div>
          <Field label="Note" htmlFor="adv-note" hint="Optional">
            <Input
              id="adv-note"
              name="note"
              maxLength={300}
              defaultValue={state.values?.note ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function SalaryItemDialog({
  slug,
  item,
}: {
  slug: string;
  item?: { id: string; name: string };
}) {
  return (
    <ActionDialog
      title={item ? `Rename ${item.name}` : "Add a pay item"}
      description={
        item
          ? "The new name shows on salaries prepared from now on."
          : "For example Meal allowance (paid) or Cooperative contribution (deducted)."
      }
      action={saveSalaryItem}
      hidden={{ slug, id: item?.id ?? "" }}
      trigger={
        item ? (
          <Button variant="ghost" size="sm" aria-label={`Rename ${item.name}`}>
            <PencilIcon /> Rename
          </Button>
        ) : (
          <Button>
            <PlusIcon /> Add pay item
          </Button>
        )
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field label="Name" htmlFor="item-name" error={state.fieldErrors?.name}>
            <Input
              id="item-name"
              name="name"
              maxLength={60}
              defaultValue={state.values?.name ?? item?.name ?? ""}
              {...errorProps(state, "name")}
            />
          </Field>
          {!item ? (
            <Field label="Type" htmlFor="item-kind">
              <NativeSelect
                id="item-kind"
                name="kind"
                defaultValue={state.values?.kind ?? "earning"}
              >
                <option value="earning">Paid to the staff member</option>
                <option value="deduction">Deducted from salary</option>
              </NativeSelect>
            </Field>
          ) : null}
        </div>
      )}
    </ActionDialog>
  );
}
