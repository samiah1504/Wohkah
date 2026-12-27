"use server";

import { z } from "zod";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import type { FormState } from "@/lib/forms";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const checkbox = z
  .literal("on")
  .optional()
  .transform((v) => v === "on");

const datesSchema = z
  .object({
    leaveTypeId: z.uuid("Choose the type of leave."),
    startDate: z.iso.date("Choose the first day."),
    endDate: z.iso
      .date()
      .optional()
      .or(z.literal("").transform(() => undefined)),
    halfDay: checkbox,
  })
  .transform((d) => ({ ...d, endDate: d.halfDay ? d.startDate : (d.endDate ?? d.startDate) }))
  .superRefine((d, ctx) => {
    if (d.endDate < d.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "The last day can't be before the first.",
      });
    }
  });

export async function requestLeave(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: z.intersection(datesSchema, z.object({ reason: optionalText(500) })),
    successMessage: "Leave request sent.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase.rpc("request_leave", {
        p_company: ctx.company.id,
        p_type: data.leaveTypeId,
        p_start: data.startDate,
        p_end: data.endDate,
        p_half: data.halfDay,
        p_reason: data.reason ?? "",
      });
      check(error, "request leave");
    },
  });
}

export async function recordLeave(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "leave.manage",
    schema: z.intersection(
      datesSchema,
      z.object({ employeeId: z.uuid("Choose a staff member."), note: optionalText(500) }),
    ),
    successMessage: "Leave recorded.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("record_leave", {
        p_employee: data.employeeId,
        p_type: data.leaveTypeId,
        p_start: data.startDate,
        p_end: data.endDate,
        p_half: data.halfDay,
        p_note: data.note ?? "",
      });
      check(error, "record leave");
    },
  });
}

export async function decideLeave(_prev: FormState, formData: FormData) {
  const yes = formData.get("answer") === "yes";
  return workspaceAction({
    formData,
    permission: "leave.manage",
    schema: z.object({ id: z.uuid(), answer: z.enum(["yes", "no"]), note: optionalText(500) }),
    successMessage: yes ? "Leave approved." : "Leave declined.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("decide_leave", {
        p_request: data.id,
        p_approve: data.answer === "yes",
        p_note: data.note ?? "",
      });
      check(error, "decide leave");
    },
  });
}

export async function cancelLeave(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: z.object({ id: z.uuid() }),
    successMessage: "Leave cancelled.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_leave", { p_request: data.id });
      check(error, "cancel leave");
    },
  });
}

export async function adjustBalance(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "leave.manage",
    schema: z.object({
      employeeId: z.uuid(),
      leaveTypeId: z.uuid("Choose the type of leave."),
      year: z.coerce.number().int().min(2000).max(2200),
      days: z.coerce
        .number({ error: "Enter a number of days." })
        .refine((n) => n !== 0 && Math.abs(n) <= 365 && Number.isInteger(n * 2), {
          message: "Enter whole or half days, for example 2 or -1.5.",
        }),
      note: z.string().trim().min(3, "Say why you're changing the balance.").max(300),
    }),
    successMessage: "Balance updated.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("adjust_leave_balance", {
        p_employee: data.employeeId,
        p_type: data.leaveTypeId,
        p_year: data.year,
        p_days: data.days,
        p_note: data.note,
      });
      check(error, "adjust leave balance");
    },
  });
}

const typeSchema = z.object({
  id: z
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "Enter a name.").max(60, "That name is too long."),
  limited: checkbox,
  daysPerYear: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(
      z
        .number({ error: "Enter a number of days." })
        .min(0, "Use 0 or more.")
        .max(365, "Use at most 365 days.")
        .refine((n) => Number.isInteger(n * 2), "Use whole or half days.")
        .nullable(),
    ),
  carryOverMax: z.coerce
    .number({ error: "Enter a number of days." })
    .min(0, "Use 0 or more.")
    .max(365, "Use at most 365 days.")
    .refine((n) => Number.isInteger(n * 2), "Use whole or half days.")
    .default(0),
  paid: checkbox,
});

export async function saveLeaveType(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "leave.manage",
    schema: typeSchema,
    successMessage: "Leave type saved.",
    run: async ({ ctx, data, supabase }) => {
      if (data.limited && data.daysPerYear === null) {
        throw new ActionError(
          "Enter how many days staff get each year, or untick the yearly limit.",
        );
      }
      const fields = {
        name: data.name,
        days_per_year: data.limited ? data.daysPerYear : null,
        carry_over_max: data.limited ? data.carryOverMax : 0,
        paid: data.paid,
      };
      const { error } = data.id
        ? await supabase
            .from("leave_types")
            .update({ ...fields, updated_at: new Date().toISOString() })
            .eq("id", data.id)
            .eq("company_id", ctx.company.id)
        : await supabase
            .from("leave_types")
            .insert({ ...fields, company_id: ctx.company.id, sort_order: 100 });
      check(error, "save leave type");
    },
  });
}

export async function setLeaveTypeArchived(_prev: FormState, formData: FormData) {
  const archive = formData.get("archive") === "true";
  return workspaceAction({
    formData,
    permission: "leave.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: archive ? "Leave type archived." : "Leave type restored.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("leave_types")
        .update({ archived_at: archive ? new Date().toISOString() : null })
        .eq("id", data.id)
        .eq("company_id", ctx.company.id);
      check(error, "archive leave type");
    },
  });
}
