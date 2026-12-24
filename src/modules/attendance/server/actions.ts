"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { refresh } from "next/cache";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { getTenant } from "@/lib/tenancy";
import { createClient } from "@/lib/supabase/server";
import { userMessageFor } from "@/lib/errors";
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
});

export async function saveAttendanceSettings(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "attendance.manage",
    schema: settingsSchema,
    successMessage: "Attendance settings saved.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase.from("attendance_settings").upsert(
        {
          company_id: ctx.company.id,
          require_photo: data.requirePhoto,
          max_accuracy_m: data.maxAccuracyM,
        },
        { onConflict: "company_id" },
      );
      check(error, "save attendance settings");
    },
  });
}
