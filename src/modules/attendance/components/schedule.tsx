"use client";

import { useState } from "react";
import { CalendarClockIcon, PencilIcon, RepeatIcon, TimerResetIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ActionButton, ActionDialog } from "@/components/action-forms";
import { errorProps } from "@/components/forms";
import { WEEKDAY_SHORT } from "@/lib/copy/attendance";
import type { FormState } from "@/lib/forms";
import {
  clearStaffHours,
  requestCorrection,
  requestSwap,
  saveShift,
  saveStaffHours,
} from "../server/actions";

// Monday first, as most rosters are written.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function DayCheckboxes({ selected, state }: { selected: number[]; state: FormState }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Working days</legend>
      <div className="flex flex-wrap gap-2">
        {WEEK_ORDER.map((d) => (
          <label
            key={d}
            className="has-checked:bg-primary/15 flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm"
          >
            <input
              type="checkbox"
              name="workingDays"
              value={d}
              defaultChecked={selected.includes(d)}
              className="size-4"
            />
            {WEEKDAY_SHORT[d]}
          </label>
        ))}
      </div>
      {state.fieldErrors?.workingDays ? (
        <p className="text-destructive text-sm">{state.fieldErrors.workingDays}</p>
      ) : null}
    </fieldset>
  );
}

export function StaffHoursDialog({
  slug,
  employee,
  hours,
  custom,
}: {
  slug: string;
  employee: { id: string; name: string };
  hours: { days: number[]; start: string; end: string };
  custom: boolean;
}) {
  return (
    <span className="inline-flex gap-1">
      <ActionDialog
        title={`Working hours: ${employee.name}`}
        description="Their regular days and hours. A shift on the roster replaces these for that day."
        action={saveStaffHours}
        hidden={{ slug, employeeId: employee.id }}
        trigger={
          <Button variant="ghost" size="sm" aria-label={`Set working hours for ${employee.name}`}>
            <PencilIcon /> Hours
          </Button>
        }
      >
        {(state) => (
          <div className="grid gap-4">
            <DayCheckboxes selected={hours.days} state={state} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Starts" htmlFor="hours-start" error={state.fieldErrors?.startTime}>
                <Input
                  id="hours-start"
                  name="startTime"
                  type="time"
                  defaultValue={state.values?.startTime ?? hours.start}
                  {...errorProps(state, "startTime")}
                />
              </Field>
              <Field label="Ends" htmlFor="hours-end" error={state.fieldErrors?.endTime}>
                <Input
                  id="hours-end"
                  name="endTime"
                  type="time"
                  defaultValue={state.values?.endTime ?? hours.end}
                  {...errorProps(state, "endTime")}
                />
              </Field>
            </div>
          </div>
        )}
      </ActionDialog>
      {custom ? (
        <ActionButton
          action={clearStaffHours}
          hidden={{ slug, employeeId: employee.id }}
          variant="ghost"
          confirm="Use the business's hours?"
        >
          <TimerResetIcon /> Reset
        </ActionButton>
      ) : null}
    </span>
  );
}

export function ShiftDialog({
  slug,
  employee,
  date,
  dateLabel,
  shift,
  label,
}: {
  slug: string;
  employee: { id: string; name: string };
  date: string;
  dateLabel: string;
  shift: { id: string; start: string; end: string; dayOff: boolean; note: string | null } | null;
  label: React.ReactNode;
}) {
  const [dayOff, setDayOff] = useState(shift?.dayOff ?? false);
  return (
    <ActionDialog
      title={`${employee.name}, ${dateLabel}`}
      description="A shift replaces their regular hours for this day."
      action={saveShift}
      hidden={{ slug, employeeId: employee.id, date }}
      submitLabel="Save shift"
      trigger={
        <button
          type="button"
          className="hover:bg-subtle w-full rounded-md px-1.5 py-1 text-left text-xs"
          aria-label={`Shift for ${employee.name} on ${dateLabel}`}
        >
          {label}
        </button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="dayOff"
              checked={dayOff}
              onChange={(e) => setDayOff(e.target.checked)}
              className="size-4"
            />
            Day off
          </label>
          {!dayOff ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Starts" htmlFor="shift-start" error={state.fieldErrors?.startTime}>
                <Input
                  id="shift-start"
                  name="startTime"
                  type="time"
                  defaultValue={state.values?.startTime ?? shift?.start ?? "08:00"}
                  {...errorProps(state, "startTime")}
                />
              </Field>
              <Field label="Ends" htmlFor="shift-end" error={state.fieldErrors?.endTime}>
                <Input
                  id="shift-end"
                  name="endTime"
                  type="time"
                  defaultValue={state.values?.endTime ?? shift?.end ?? "17:00"}
                  {...errorProps(state, "endTime")}
                />
              </Field>
            </div>
          ) : null}
          <Field label="Note" htmlFor="shift-note" hint="Optional">
            <Input
              id="shift-note"
              name="note"
              maxLength={200}
              defaultValue={state.values?.note ?? shift?.note ?? ""}
            />
          </Field>
          {shift ? (
            <label className="flex items-center gap-2 border-t pt-3 text-sm">
              <input type="checkbox" name="remove" className="size-4" />
              Remove this shift (their regular hours apply)
            </label>
          ) : null}
        </div>
      )}
    </ActionDialog>
  );
}

export function SwapRequestDialog({
  slug,
  shiftId,
  shiftLabel,
  colleagues,
}: {
  slug: string;
  shiftId: string;
  shiftLabel: string;
  colleagues: { id: string; name: string; shifts: { id: string; label: string }[] }[];
}) {
  const [colleague, setColleague] = useState("");
  const theirs = colleagues.find((c) => c.id === colleague)?.shifts ?? [];
  return (
    <ActionDialog
      title="Ask a colleague to swap"
      description={`Your shift: ${shiftLabel}. Your colleague agrees first, then a manager approves.`}
      action={requestSwap}
      hidden={{ slug, shiftId }}
      submitLabel="Send request"
      trigger={
        <Button variant="outline" size="sm">
          <RepeatIcon /> Swap
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <Field label="Colleague" htmlFor="swap-colleague" error={state.fieldErrors?.colleagueId}>
            <NativeSelect
              id="swap-colleague"
              name="colleagueId"
              value={colleague}
              onChange={(e) => setColleague(e.target.value)}
              {...errorProps(state, "colleagueId")}
            >
              <option value="">Choose…</option>
              {colleagues.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field
            label="Their shift you'll take"
            htmlFor="swap-theirs"
            hint="Or leave this to just give your shift away"
          >
            <NativeSelect id="swap-theirs" name="colleagueShiftId" defaultValue="">
              <option value="">None, they just take my shift</option>
              {theirs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reason" htmlFor="swap-reason" hint="Optional">
            <Input id="swap-reason" name="reason" maxLength={300} />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}

export function CorrectionDialog({ slug, today }: { slug: string; today: string }) {
  return (
    <ActionDialog
      title="Ask for a correction"
      description="Forgot to clock in or out, or a time is wrong? Tell your manager the right times. Nothing changes until they approve."
      action={requestCorrection}
      hidden={{ slug }}
      submitLabel="Send to my manager"
      trigger={
        <Button variant="outline">
          <CalendarClockIcon /> Ask for a correction
        </Button>
      }
    >
      {(state) => (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Day" htmlFor="corr-date" error={state.fieldErrors?.date}>
              <Input
                id="corr-date"
                name="date"
                type="date"
                max={today}
                defaultValue={state.values?.date ?? today}
                {...errorProps(state, "date")}
              />
            </Field>
            <Field label="Clock in" htmlFor="corr-in" error={state.fieldErrors?.clockIn}>
              <Input
                id="corr-in"
                name="clockIn"
                type="time"
                defaultValue={state.values?.clockIn ?? ""}
                {...errorProps(state, "clockIn")}
              />
            </Field>
            <Field label="Clock out" htmlFor="corr-out" error={state.fieldErrors?.clockOut}>
              <Input
                id="corr-out"
                name="clockOut"
                type="time"
                defaultValue={state.values?.clockOut ?? ""}
                {...errorProps(state, "clockOut")}
              />
            </Field>
          </div>
          <Field label="What happened" htmlFor="corr-reason" error={state.fieldErrors?.reason}>
            <Textarea
              id="corr-reason"
              name="reason"
              rows={2}
              maxLength={500}
              defaultValue={state.values?.reason ?? ""}
              placeholder="e.g. My phone died before I could clock out"
              {...errorProps(state, "reason")}
            />
          </Field>
        </div>
      )}
    </ActionDialog>
  );
}
