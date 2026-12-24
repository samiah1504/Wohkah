"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { refresh } from "next/cache";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { getTenant } from "@/lib/tenancy";
import { createClient } from "@/lib/supabase/server";
import { userMessageFor } from "@/lib/errors";
import { assertFeature } from "@/lib/entitlements";
import { requestMeta } from "@/lib/request-meta";
import { zonedInstant, todayIn } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { myEmployeeId } from "./queries";

const PHOTO_BUCKET = "attendance-photos";
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const slugSchema = z.string().min(1).max(80);

export async function acceptLocationNotice(slug: string): Promise<Result> {
  const ctx = await getTenant(slugSchema.parse(slug));
  if (!ctx) return { ok: false, message: "This business account isn't available." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_location_notice", { p_company: ctx.company.id });
  if (error) return { ok: false, message: userMessageFor(error) };
  refresh();
  return { ok: true };
}

/** A one-off upload link for a clock-in photo in the staff member's own folder. */
export async function prepareClockPhoto(input: {
  slug: string;
  size: number;
  type: string;
}): Promise<Result<{ path: string; url: string }>> {
  const ctx = await getTenant(slugSchema.parse(input.slug));
  if (!ctx) return { ok: false, message: "This business account isn't available." };
  if (!["image/jpeg", "image/webp"].includes(input.type) || input.size <= 0) {
    return { ok: false, message: "We couldn't use that photo. Try again." };
  }
  if (input.size > PHOTO_MAX_BYTES) return { ok: false, message: "That photo is too large." };
  const employeeId = await myEmployeeId(ctx);
  if (!employeeId) return { ok: false, message: userMessageFor({ message: "no_staff_record" }) };
  const ext = input.type === "image/webp" ? "webp" : "jpg";
  const path = `${ctx.company.id}/${employeeId}/${randomUUID()}.${ext}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[attendance] photo upload link failed", { message: error?.message });
    return { ok: false, message: "We couldn't prepare the photo upload. Please try again." };
  }
  return { ok: true, path, url: data.signedUrl };
}

const clockSchema = z.object({
  slug: slugSchema,
  action: z.enum(["in", "out"]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().positive().max(100_000),
  requestId: z.uuid(),
  photoPath: z.string().max(300).nullable(),
});

export type ClockResult = Result<{
  action: "in" | "out";
  at: string;
  location: string;
  distance: number;
}>;

/** Clock in or out. The database checks the location; this only passes it on. */
export async function clockAttendance(input: z.input<typeof clockSchema>): Promise<ClockResult> {
  const parsed = clockSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: userMessageFor({ message: "location_missing" }) };
  const data = parsed.data;
  const ctx = await getTenant(data.slug);
  if (!ctx) return { ok: false, message: "This business account isn't available." };
  const meta = await requestMeta();
  const supabase = await createClient();
  const { data: row, error } = await supabase.rpc("clock_attendance", {
    p_company: ctx.company.id,
    p_action: data.action,
    p_lat: data.latitude,
    p_lng: data.longitude,
    p_accuracy: data.accuracy,
    p_request_id: data.requestId,
    p_photo_path: data.photoPath ?? undefined,
    p_user_agent: meta.userAgent?.slice(0, 300) ?? undefined,
  });
  if (error) {
    const message = userMessageFor(error);
    if (message.startsWith("Something went wrong")) {
      console.error("[attendance] clock failed", { code: error.code, message: error.message });
    }
    return { ok: false, message };
  }
  const r = row as { action: "in" | "out"; at: string; location: string; distance_m: number };
  refresh();
  return {
    ok: true,
    action: r.action,
    at: r.at,
    location: r.location,
    distance: Number(r.distance_m),
  };
}

// ---------------------------------------------------------------------------
// Managers
// ---------------------------------------------------------------------------
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time like 08:30.");
const manualSchema = z
  .object({
    employeeId: z.uuid(),
    date: z.iso.date("Choose a date."),
    clockIn: time,
    clockOut: time.optional().or(z.literal("").transform(() => undefined)),
    note: z.string().trim().min(3, "Say why you're recording this by hand.").max(500),
  })
  .superRefine((d, ctx) => {
    if (d.clockOut && d.clockOut <= d.clockIn) {
      ctx.addIssue({
        code: "custom",
        path: ["clockOut"],
        message: "Clock-out must be after clock-in on the same day.",
      });
    }
  });

export async function recordManually(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: manualSchema,
    successMessage: "Attendance recorded.",
    run: async ({ ctx, data, supabase }) => {
      if (data.date > todayIn(ctx.company.timezone)) {
        throw new ActionError("You can't record attendance for a future day.");
      }
      const { error } = await supabase.rpc("record_attendance_manually", {
        p_employee: data.employeeId,
        p_date: data.date,
        p_in: zonedInstant(data.date, data.clockIn, ctx.company.timezone),
        // null = still at work (the generated types don't mark it nullable).
        p_out: (data.clockOut
          ? zonedInstant(data.date, data.clockOut, ctx.company.timezone)
          : null) as unknown as string,
        p_note: data.note,
      });
      check(error, "record attendance");
    },
  });
}

const settingsSchema = z.object({
  requirePhoto: z
    .literal("on")
    .optional()
    .transform((v) => v === "on"),
  maxAccuracyM: z.coerce
    .number()
    .int()
    .min(20, "Use at least 20 metres.")
    .max(500, "Use at most 500 metres."),
  lateGraceMinutes: z.coerce
    .number()
    .int("Enter whole minutes.")
    .min(0, "Use 0 minutes or more.")
    .max(120, "Use at most 120 minutes.")
    .optional(),
});

export async function saveAttendanceSettings(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: settingsSchema,
    successMessage: "Attendance settings saved.",
    run: async ({ ctx, data, supabase }) => {
      const fields = {
        require_photo: data.requirePhoto,
        max_accuracy_m: data.maxAccuracyM,
        ...(data.lateGraceMinutes !== undefined
          ? { late_grace_minutes: data.lateGraceMinutes }
          : {}),
        updated_at: new Date().toISOString(),
      };
      // Update, or insert the first time (an upsert would also try to update company_id).
      const { data: updated, error } = await supabase
        .from("attendance_settings")
        .update(fields)
        .eq("company_id", ctx.company.id)
        .select("company_id");
      check(error, "save attendance settings");
      if (!updated?.length) {
        const { error: insertError } = await supabase
          .from("attendance_settings")
          .insert({ ...fields, company_id: ctx.company.id });
        check(insertError, "save attendance settings");
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Starter: breaks, hours, rosters, swaps and corrections
// ---------------------------------------------------------------------------
const breakSchema = z.object({
  slug: slugSchema,
  action: z.enum(["start", "end"]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().positive().max(100_000),
  requestId: z.uuid(),
});

export async function takeBreak(
  input: z.input<typeof breakSchema>,
): Promise<Result<{ action: "start" | "end"; at: string }>> {
  const parsed = breakSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: userMessageFor({ message: "location_missing" }) };
  const ctx = await getTenant(parsed.data.slug);
  if (!ctx) return { ok: false, message: "This business account isn't available." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_break", {
    p_company: ctx.company.id,
    p_action: parsed.data.action,
    p_lat: parsed.data.latitude,
    p_lng: parsed.data.longitude,
    p_accuracy: parsed.data.accuracy,
    p_request_id: parsed.data.requestId,
  });
  if (error) return { ok: false, message: userMessageFor(error) };
  refresh();
  const r = data as { action: "start" | "end"; at: string };
  return { ok: true, action: r.action, at: r.at };
}

const hoursSchema = z
  .object({
    employeeId: z.uuid(),
    // Sent as a JSON list (checkbox values are joined before validation).
    workingDays: z
      .string()
      .transform((v) => JSON.parse(v) as unknown)
      .pipe(
        z.array(z.coerce.number().int().min(0).max(6)).min(1, "Choose at least one working day."),
      ),
    startTime: time,
    endTime: time,
  })
  .refine((d) => d.endTime > d.startTime, {
    path: ["endTime"],
    message: "The end time must be after the start time.",
  });

export async function saveStaffHours(_prev: FormState, formData: FormData) {
  const fd = new FormData();
  for (const [k, v] of formData) if (k !== "workingDays") fd.append(k, v);
  fd.append("workingDays", JSON.stringify(formData.getAll("workingDays").map(String)));
  return workspaceAction({
    formData: fd,
    permission: "attendance.manage",
    schema: hoursSchema,
    successMessage: "Working hours saved.",
    run: async ({ ctx, data, supabase }) => {
      const fields = {
        working_days: data.workingDays,
        start_time: data.startTime,
        end_time: data.endTime,
        updated_at: new Date().toISOString(),
      };
      const { data: updated, error: updateError } = await supabase
        .from("staff_work_hours")
        .update(fields)
        .eq("company_id", ctx.company.id)
        .eq("employee_id", data.employeeId)
        .select("employee_id");
      check(updateError, "save working hours");
      const { error } = updated?.length
        ? { error: null }
        : await supabase
            .from("staff_work_hours")
            .insert({ ...fields, company_id: ctx.company.id, employee_id: data.employeeId });
      check(error, "save working hours");
    },
  });
}

export async function clearStaffHours(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: z.object({ employeeId: z.uuid() }),
    successMessage: "They now follow the business's working hours.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("staff_work_hours")
        .delete()
        .eq("company_id", ctx.company.id)
        .eq("employee_id", data.employeeId);
      check(error, "clear working hours");
    },
  });
}

const shiftSchema = z
  .object({
    employeeId: z.uuid(),
    date: z.iso.date("Choose a date."),
    dayOff: z
      .literal("on")
      .optional()
      .transform((v) => v === "on"),
    startTime: time.optional().or(z.literal("").transform(() => undefined)),
    endTime: time.optional().or(z.literal("").transform(() => undefined)),
    note: z.string().trim().max(200).optional(),
    remove: z
      .literal("on")
      .optional()
      .transform((v) => v === "on"),
  })
  .superRefine((d, ctx) => {
    if (d.dayOff || d.remove) return;
    if (!d.startTime)
      ctx.addIssue({ code: "custom", path: ["startTime"], message: "Enter a start time." });
    if (!d.endTime)
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Enter an end time." });
    if (d.startTime && d.endTime && d.endTime <= d.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "The shift must end after it starts, on the same day.",
      });
    }
  });

export async function saveShift(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: shiftSchema,
    successMessage: "Shift saved.",
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "full_attendance");
      const fields = {
        start_time: data.dayOff ? null : data.startTime!,
        end_time: data.dayOff ? null : data.endTime!,
        day_off: data.dayOff,
        note: data.note || null,
      };
      const { data: existing, error: findError } = await supabase
        .from("shifts")
        .select("id")
        .eq("company_id", ctx.company.id)
        .eq("employee_id", data.employeeId)
        .eq("work_date", data.date)
        .maybeSingle();
      check(findError, "find shift");
      if (data.remove) {
        if (existing) {
          const { error } = await supabase.from("shifts").delete().eq("id", existing.id);
          check(error, "remove shift");
        }
        return { status: "success", message: "Shift removed. Their regular hours apply that day." };
      }
      const { error } = existing
        ? await supabase
            .from("shifts")
            .update({ ...fields, updated_at: new Date().toISOString() })
            .eq("id", existing.id)
        : await supabase.from("shifts").insert({
            ...fields,
            company_id: ctx.company.id,
            employee_id: data.employeeId,
            work_date: data.date,
          });
      check(error, "save shift");
    },
  });
}

export async function requestSwap(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: z.object({
      shiftId: z.uuid(),
      colleagueId: z.uuid("Choose a colleague."),
      colleagueShiftId: z
        .uuid()
        .optional()
        .or(z.literal("").transform(() => undefined)),
      reason: z.string().trim().max(300).optional(),
    }),
    successMessage: "Swap request sent to your colleague.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("request_shift_swap", {
        p_shift: data.shiftId,
        p_colleague: data.colleagueId,
        p_colleague_shift: (data.colleagueShiftId ?? null) as unknown as string,
        p_reason: data.reason ?? "",
      });
      check(error, "request swap");
    },
  });
}

const swapAnswer = z.object({ id: z.uuid(), answer: z.enum(["yes", "no"]) });

export async function answerSwap(_prev: FormState, formData: FormData) {
  const yes = formData.get("answer") === "yes";
  return workspaceAction({
    formData,
    schema: swapAnswer,
    successMessage: yes ? "You agreed. A manager will now approve it." : "Swap declined.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("answer_shift_swap", {
        p_request: data.id,
        p_accept: data.answer === "yes",
      });
      check(error, "answer swap");
    },
  });
}

export async function cancelSwap(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: z.object({ id: z.uuid() }),
    successMessage: "Swap request cancelled.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_shift_swap", { p_request: data.id });
      check(error, "cancel swap");
    },
  });
}

export async function decideSwap(_prev: FormState, formData: FormData) {
  const yes = formData.get("answer") === "yes";
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: swapAnswer,
    successMessage: yes ? "Swap approved. The roster is updated." : "Swap declined.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("decide_shift_swap", {
        p_request: data.id,
        p_approve: data.answer === "yes",
      });
      check(error, "decide swap");
    },
  });
}

const correctionSchema = z
  .object({
    date: z.iso.date("Choose a date."),
    clockIn: time,
    clockOut: time.optional().or(z.literal("").transform(() => undefined)),
    reason: z.string().trim().min(3, "Say what happened.").max(500),
  })
  .superRefine((d, ctx) => {
    if (d.clockOut && d.clockOut <= d.clockIn) {
      ctx.addIssue({
        code: "custom",
        path: ["clockOut"],
        message: "Clock-out must be after clock-in on the same day.",
      });
    }
  });

export async function requestCorrection(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: correctionSchema,
    successMessage: "Correction sent to your manager.",
    run: async ({ ctx, data, supabase }) => {
      if (data.date > todayIn(ctx.company.timezone)) {
        throw new ActionError("You can't correct a day that hasn't happened yet.");
      }
      const { error } = await supabase.rpc("request_attendance_correction", {
        p_company: ctx.company.id,
        p_date: data.date,
        p_in: zonedInstant(data.date, data.clockIn, ctx.company.timezone),
        p_out: (data.clockOut
          ? zonedInstant(data.date, data.clockOut, ctx.company.timezone)
          : null) as unknown as string,
        p_reason: data.reason,
      });
      check(error, "request correction");
    },
  });
}

export async function cancelCorrection(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: z.object({ id: z.uuid() }),
    successMessage: "Correction request cancelled.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_attendance_correction", { p_id: data.id });
      check(error, "cancel correction");
    },
  });
}

export async function decideCorrection(_prev: FormState, formData: FormData) {
  const yes = formData.get("answer") === "yes";
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: swapAnswer.extend({ note: z.string().trim().max(500).optional() }),
    successMessage: yes ? "Correction approved. The record is updated." : "Correction declined.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("decide_attendance_correction", {
        p_id: data.id,
        p_approve: data.answer === "yes",
        p_note: data.note ?? "",
      });
      check(error, "decide correction");
    },
  });
}
