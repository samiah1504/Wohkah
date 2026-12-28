"use server";

import { z } from "zod";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { errorState, type FormState } from "@/lib/forms";
import { monthStart, parseNaira } from "../lib";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const checkbox = z
  .literal("on")
  .optional()
  .transform((v) => v === "on");
const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/, "Choose a month.")
  .transform((m) => monthStart(m.length === 7 ? `${m}-01` : m));
const money = (message = "Enter an amount in naira, for example 150000 or 150,000.50.") =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      const kobo = parseNaira(v);
      if (kobo === null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return kobo;
    });

/** Set a salary: one amount field per pay item, named item:<id>. Empty means not paid. */
export async function setSalary(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.looseObject({
      employeeId: z.uuid(),
      from: month,
      note: optionalText(300),
    }),
    successMessage: "Salary saved.",
    run: async ({ data, supabase }) => {
      const lines: { item_id: string; amount_kobo: number }[] = [];
      const fieldErrors: Record<string, string> = {};
      for (const [key, value] of formData.entries()) {
        if (!key.startsWith("item:") || typeof value !== "string" || !value.trim()) continue;
        const kobo = parseNaira(value);
        if (kobo === null) fieldErrors[key] = "Enter an amount in naira, or leave it empty.";
        else lines.push({ item_id: key.slice(5), amount_kobo: kobo });
      }
      if (Object.keys(fieldErrors).length) {
        return errorState("Check the highlighted amounts.", {
          fieldErrors,
          values: Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)])),
        });
      }
      if (!lines.length) throw new ActionError("Enter at least one amount, such as basic salary.");
      const { error } = await supabase.rpc("set_staff_salary", {
        p_employee: data.employeeId,
        p_from: data.from,
        p_lines: lines,
        p_note: data.note ?? "",
      });
      check(error, "set salary");
    },
  });
}

export async function createRun(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      period: month,
      branchId: z
        .uuid()
        .optional()
        .or(z.literal("").transform(() => undefined)),
    }),
    successMessage: "Salaries prepared. Check them, then approve.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase.rpc("create_salary_run", {
        p_company: ctx.company.id,
        p_period: data.period,
        p_branch: (data.branchId ?? null) as unknown as string,
      });
      check(error, "create salary run");
    },
  });
}

export async function recalculateRun(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: "Salaries recalculated with the latest salaries, bonuses and deductions.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("recalculate_salary_run", { p_run: data.id });
      check(error, "recalculate salary run");
    },
  });
}

export async function deleteRun(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: "Removed. You can prepare this month again.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("delete_salary_run", { p_run: data.id });
      check(error, "delete salary run");
    },
  });
}

export async function approveRun(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.approve",
    schema: z.object({ id: z.uuid() }),
    run: async ({ data, supabase }) => {
      const { data: status, error } = await supabase.rpc("approve_salary_run", { p_run: data.id });
      check(error, "approve salary run");
      return {
        status: "success",
        message:
          status === "locked"
            ? "Salaries approved and locked. Record payments as you make them."
            : "Approved. Another person with approval access now gives the second approval.",
      };
    },
  });
}

export async function returnRun(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.approve",
    schema: z.object({ id: z.uuid() }),
    successMessage: "Sent back to be checked again.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("return_salary_run", { p_run: data.id });
      check(error, "return salary run");
    },
  });
}

export async function recordPayment(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      runId: z.uuid(),
      employeeId: z.uuid(),
      paidOn: z.iso.date("Choose the date you paid."),
      method: z.enum(["bank_transfer", "cash", "other"], "Choose how you paid."),
      reference: optionalText(100),
    }),
    successMessage: "Payment recorded.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("record_salary_payment", {
        p_run: data.runId,
        p_employee: data.employeeId,
        p_paid_on: data.paidOn,
        p_method: data.method,
        p_reference: data.reference ?? "",
      });
      check(error, "record salary payment");
    },
  });
}

export async function voidPayment(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      id: z.uuid(),
      reason: z.string().trim().min(3, "Say why you're removing this payment record.").max(300),
    }),
    successMessage: "Payment record removed.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("void_salary_payment", {
        p_payment: data.id,
        p_reason: data.reason,
      });
      check(error, "void salary payment");
    },
  });
}

export async function addAdjustment(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      employeeId: z.uuid("Choose a staff member."),
      period: month,
      kind: z.enum(["earning", "deduction"]),
      label: z.string().trim().min(1, "Describe it, for example Sales bonus.").max(60),
      amount: money(),
      note: optionalText(300),
    }),
    successMessage: "Added. It's included when that month's salaries are prepared.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("add_salary_adjustment", {
        p_employee: data.employeeId,
        p_period: data.period,
        p_kind: data.kind,
        p_label: data.label,
        p_amount_kobo: data.amount,
        p_note: data.note ?? "",
      });
      check(error, "add salary adjustment");
    },
  });
}

export async function removeAdjustment(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: "Removed.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("remove_salary_adjustment", { p_adjustment: data.id });
      check(error, "remove salary adjustment");
    },
  });
}

export async function addAdvance(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      employeeId: z.uuid("Choose a staff member."),
      amount: money(),
      monthly: money("Enter the amount taken from each month's salary."),
      firstPeriod: month,
      givenOn: z.iso.date("Choose the date you gave the advance."),
      note: optionalText(300),
    }),
    successMessage: "Advance recorded. Repayments are taken from salary each month.",
    run: async ({ data, supabase }) => {
      if (data.monthly > data.amount) {
        return errorState("Check the highlighted fields.", {
          fieldErrors: { monthly: "The monthly repayment can't be more than the advance." },
          values: Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)])),
        });
      }
      const { error } = await supabase.rpc("add_salary_advance", {
        p_employee: data.employeeId,
        p_amount_kobo: data.amount,
        p_monthly_kobo: data.monthly,
        p_first_period: data.firstPeriod,
        p_given_on: data.givenOn,
        p_note: data.note ?? "",
      });
      check(error, "add salary advance");
    },
  });
}

export async function stopAdvance(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: "Repayments stopped.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("stop_salary_advance", { p_advance: data.id });
      check(error, "stop salary advance");
    },
  });
}

export async function saveSalaryItem(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      id: z
        .uuid()
        .optional()
        .or(z.literal("").transform(() => undefined)),
      name: z.string().trim().min(1, "Enter a name.").max(60, "That name is too long."),
      kind: z.enum(["earning", "deduction"]).optional(),
    }),
    successMessage: "Pay item saved.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = data.id
        ? await supabase
            .from("salary_items")
            .update({ name: data.name, updated_at: new Date().toISOString() })
            .eq("id", data.id)
            .eq("company_id", ctx.company.id)
        : await supabase
            .from("salary_items")
            .insert({ company_id: ctx.company.id, name: data.name, kind: data.kind ?? "earning" });
      check(error, "save pay item");
    },
  });
}

export async function setSalaryItemArchived(_prev: FormState, formData: FormData) {
  const archive = formData.get("archive") === "true";
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({ id: z.uuid() }),
    successMessage: archive ? "Pay item archived." : "Pay item restored.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("salary_items")
        .update({ archived_at: archive ? new Date().toISOString() : null })
        .eq("id", data.id)
        .eq("company_id", ctx.company.id);
      check(error, "archive pay item");
    },
  });
}

export async function saveSalarySettings(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "salaries.manage",
    schema: z.object({
      payDay: z
        .string()
        .trim()
        .optional()
        .transform((v) => (v ? Number(v) : null))
        .pipe(
          z
            .number()
            .int()
            .min(1, "Use a day from 1 to 31.")
            .max(31, "Use a day from 1 to 31.")
            .nullable(),
        ),
      requireSecondApproval: checkbox,
      deductUnpaidLeave: checkbox,
      lateness: z
        .string()
        .trim()
        .optional()
        .transform((v, ctx) => {
          if (!v || v === "0") return 0;
          const kobo = parseNaira(v);
          if (kobo === null) {
            ctx.addIssue({ code: "custom", message: "Enter an amount in naira, or 0 for none." });
            return z.NEVER;
          }
          return kobo;
        }),
    }),
    successMessage: "Salary settings saved.",
    run: async ({ ctx, data, supabase }) => {
      const fields = {
        pay_day: data.payDay,
        require_second_approval: data.requireSecondApproval,
        deduct_unpaid_leave: data.deductUnpaidLeave,
        lateness_deduction_kobo: data.lateness,
      };
      // Update first: an upsert would also try to write company_id.
      const { data: updated, error } = await supabase
        .from("salary_settings")
        .update({ ...fields, updated_at: new Date().toISOString() })
        .eq("company_id", ctx.company.id)
        .select("company_id");
      check(error, "save salary settings");
      if (!updated?.length) {
        const { error: insertError } = await supabase
          .from("salary_settings")
          .insert({ ...fields, company_id: ctx.company.id });
        check(insertError, "save salary settings");
      }
    },
  });
}
