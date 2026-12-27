"use client";

import { useState } from "react";
import { CalendarPlusIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ActionDialog } from "@/components/action-forms";
import { errorProps } from "@/components/forms";
import type { FormState } from "@/lib/forms";
import {
  adjustBalance,
  decideLeave,
  recordLeave,
  requestLeave,
  saveLeaveType,
} from "../server/actions";

type TypeOption = { id: string; name: string; left: number | null };

function DateFields({ state, today, past }: { state: FormState; today: string; past?: boolean }) {
  const [half, setHalf] = useState(state.values?.halfDay === "on");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day" htmlFor="leave-start" error={state.fieldErrors?.startDate}>
          <Input
            id="leave-start"
            name="startDate"
            type="date"
            min={past ? undefined : today}
            defaultValue={state.values?.startDate ?? today}
            {...errorProps(state, "startDate")}
          />
        </Field>
        {!half ? (
          <Field label="Last day" htmlFor="leave-end" error={state.fieldErrors?.endDate}>
            <Input
              id="leave-end"
              name="endDate"
              type="date"
              min={past ? undefined : today}
              defaultValue={state.values?.endDate ?? ""}
              {...errorProps(state, "endDate")}
            />
          </Field>
        ) : null}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="halfDay"
          checked={half}
          onChange={(e) => setHalf(e.target.checked)}
          className="size-4"
        />
        Half a day
      </label>
      <p className="text-muted-foreground text-xs">
        Only working days count: weekends, days off and public holidays aren&apos;t taken from the
        balance.
      </p>
    </>
  );
}

function TypeSelect({ state, types }: { state: FormState; types: TypeOption[] }) {
  return (
    <Field label="Type of leave" htmlFor="leave-type" error={state.fieldErrors?.leaveTypeId}>
      <NativeSelect
        id="leave-type"
        name="leaveTypeId"
        defaultValue={state.values?.leaveTypeId ?? types[0]?.id ?? ""}
        {...errorProps(state, "leaveTypeId")}
      >
        {types.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {t.left !== null ? ` (${t.left} left)` : ""}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function RequestLeaveDialog({
  slug,
  types,
  today,
}: {
  slug: string;
  types: TypeOption[];
  today: string;
}) {
  return (
    <ActionDialog
      title="Ask for leave"
      description="Your manager will approve or decline it. You'll get a notification."
      action={requestLeave}
      hidden={{ slug }}
      submitLabel="Send request"
      trigger={
        <Button size="lg">
          <CalendarPlusIcon /> Ask for leave
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <TypeSelect state={state} types={types} />
          <DateFields state={state} today={today} />
          <Field label="Reason" htmlFor="leave-reason" hint="Optional">
            <Textarea
              id="leave-reason"
              name="reason"
              rows={2}
              maxLength={500}
              defaultValue={state.values?.reason ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function RecordLeaveDialog({
  slug,
  staff,
  types,
  today,
}: {
  slug: string;
  staff: { id: string; name: string }[];
  types: TypeOption[];
  today: string;
}) {
  return (
    <ActionDialog
      title="Record leave"
      description="For leave you've agreed already, for example sick leave phoned in. It's approved straight away and the staff member is told."
      action={recordLeave}
      hidden={{ slug }}
      submitLabel="Record leave"
      trigger={
        <Button variant="outline">
          <PlusIcon /> Record leave
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field
            label="Staff member"
            htmlFor="leave-employee"
            error={state.fieldErrors?.employeeId}
          >
            <NativeSelect
              id="leave-employee"
              name="employeeId"
              defaultValue={state.values?.employeeId ?? ""}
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
          <TypeSelect state={state} types={types} />
          <DateFields state={state} today={today} past />
          <Field label="Note" htmlFor="leave-note" hint="Optional">
            <Input
              id="leave-note"
              name="note"
              maxLength={500}
              defaultValue={state.values?.note ?? ""}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function DeclineLeaveDialog({ slug, id, name }: { slug: string; id: string; name: string }) {
  return (
    <ActionDialog
      title={`Decline ${name}'s leave?`}
      description="They'll be told. Add a note to explain, if you like."
      action={decideLeave}
      hidden={{ slug, id, answer: "no" }}
      submitLabel="Decline"
      trigger={
        <Button variant="ghost" size="sm">
          Decline
        </Button>
      }
    >
      {() => (
        <Field label="Note" htmlFor="decline-note" hint="Optional">
          <Textarea id="decline-note" name="note" rows={2} maxLength={500} />
        </Field>
      )}
    </ActionDialog>
  );
}

export function AdjustBalanceDialog({
  slug,
  employee,
  types,
  year,
}: {
  slug: string;
  employee: { id: string; name: string };
  types: { id: string; name: string }[];
  year: number;
}) {
  return (
    <ActionDialog
      title={`Change ${employee.name}'s balance`}
      description={`Add days (for example 2) or take days away (for example -1.5) for ${year}. The change and your reason are kept.`}
      action={adjustBalance}
      hidden={{ slug, employeeId: employee.id, year: String(year) }}
      submitLabel="Save"
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Change ${employee.name}'s balance`}>
          <SlidersHorizontalIcon /> Change
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <TypeSelect state={state} types={types.map((t) => ({ ...t, left: null }))} />
          <Field label="Days" htmlFor="adjust-days" error={state.fieldErrors?.days}>
            <Input
              id="adjust-days"
              name="days"
              inputMode="decimal"
              className="max-w-32"
              defaultValue={state.values?.days ?? ""}
              {...errorProps(state, "days")}
            />
          </Field>
          <Field label="Reason" htmlFor="adjust-note" error={state.fieldErrors?.note}>
            <Input
              id="adjust-note"
              name="note"
              maxLength={300}
              defaultValue={state.values?.note ?? ""}
              placeholder="e.g. Worked on a public holiday"
              {...errorProps(state, "note")}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function LeaveTypeDialog({
  slug,
  type,
}: {
  slug: string;
  type?: {
    id: string;
    name: string;
    daysPerYear: number | null;
    carryOverMax: number;
    paid: boolean;
  };
}) {
  const [limited, setLimited] = useState(type ? type.daysPerYear !== null : true);
  return (
    <ActionDialog
      title={type ? `Edit ${type.name}` : "Add a type of leave"}
      description="Changes to days apply from the next year, or to people whose year hasn't started yet. Change a balance by hand on Leave balances."
      action={saveLeaveType}
      hidden={{ slug, id: type?.id ?? "" }}
      trigger={
        type ? (
          <Button variant="ghost" size="sm" aria-label={`Edit ${type.name}`}>
            <PencilIcon /> Edit
          </Button>
        ) : (
          <Button>
            <PlusIcon /> Add type of leave
          </Button>
        )
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field label="Name" htmlFor="type-name" error={state.fieldErrors?.name}>
            <Input
              id="type-name"
              name="name"
              maxLength={60}
              defaultValue={state.values?.name ?? type?.name ?? ""}
              placeholder="e.g. Maternity leave"
              {...errorProps(state, "name")}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="limited"
              checked={limited}
              onChange={(e) => setLimited(e.target.checked)}
              className="size-4"
            />
            A set number of days each year
          </label>
          {limited ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Days each year"
                htmlFor="type-days"
                error={state.fieldErrors?.daysPerYear}
              >
                <Input
                  id="type-days"
                  name="daysPerYear"
                  inputMode="decimal"
                  defaultValue={state.values?.daysPerYear ?? type?.daysPerYear ?? ""}
                  {...errorProps(state, "daysPerYear")}
                />
              </Field>
              <Field
                label="Unused days carried over"
                htmlFor="type-carry"
                hint="Most days that move into next year (0 for none)"
                error={state.fieldErrors?.carryOverMax}
              >
                <Input
                  id="type-carry"
                  name="carryOverMax"
                  inputMode="decimal"
                  defaultValue={state.values?.carryOverMax ?? type?.carryOverMax ?? 0}
                  {...errorProps(state, "carryOverMax")}
                />
              </Field>
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              No balance is kept: staff can ask for any number of days, and you approve each
              request.
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="paid"
              defaultChecked={state.values ? state.values.paid === "on" : (type?.paid ?? true)}
              className="size-4"
            />
            Paid leave
          </label>
        </div>
      )}
    </ActionDialog>
  );
}
