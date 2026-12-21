"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ActionError, check, workspaceAction } from "@/lib/tenancy/actions";
import { getTenant } from "@/lib/tenancy";
import { can } from "@/lib/permissions";
import { assertFeature, hasFeature } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/forms";
import { CV_MAX_BYTES, CV_TYPES, STAGES, type ApplicantStage } from "@/lib/copy/recruitment";
import {
  feedbackSchema,
  hireSchema,
  idSchema,
  interviewSchema,
  manualApplicantSchema,
  noteSchema,
  openingSchema,
  openingStatusSchema,
  ratingSchema,
  stageSchema,
} from "../schemas";

const CV_BUCKET = "applicant-cvs";
const slugOf = (formData: FormData) => encodeURIComponent(String(formData.get("slug") ?? ""));

/** Local wall-clock date and time in the business's time zone, as an instant. */
function zonedInstant(date: string, time: string, timeZone: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess.getTime() - (asLocal - guess.getTime())).toISOString();
}

// ---------------------------------------------------------------------------
// Job openings
// ---------------------------------------------------------------------------
export async function saveOpening(_prev: FormState, formData: FormData) {
  let savedId: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: openingSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "recruitment");
      const fields = {
        title: data.title,
        branch_id: data.branchId,
        employment_type: data.employmentType,
        location: data.location,
        salary_text: data.salaryText,
        closing_date: data.closingDate,
        description: data.description,
        ask_cover_letter: data.askCoverLetter,
      };
      if (data.id) {
        const { data: row, error } = await supabase
          .from("job_openings")
          .update(fields)
          .eq("company_id", ctx.company.id)
          .eq("id", data.id)
          .select("id")
          .maybeSingle();
        check(error, "update job opening");
        if (!row) throw new ActionError("This job opening no longer exists.");
        savedId = row.id;
      } else {
        const { data: row, error } = await supabase
          .from("job_openings")
          .insert({ company_id: ctx.company.id, status: "draft", ...fields })
          .select("id")
          .single();
        check(error, "create job opening");
        savedId = row!.id;
      }
    },
  });
  if (savedId) redirect(`/w/${slugOf(formData)}/hiring/openings/${savedId}?saved=1`);
  return result;
}

export async function setOpeningStatus(_prev: FormState, formData: FormData) {
  const status = String(formData.get("status"));
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: openingStatusSchema,
    successMessage:
      status === "open"
        ? "Taking applications. Share the link."
        : status === "closed"
          ? "Applications closed."
          : "Moved back to draft.",
    run: async ({ ctx, data, supabase }) => {
      if (data.status === "open") assertFeature(ctx, "recruitment");
      const { data: row, error } = await supabase
        .from("job_openings")
        .update({ status: data.status })
        .eq("company_id", ctx.company.id)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      check(error, "change job opening status");
      if (!row) throw new ActionError("This job opening no longer exists.");
    },
  });
}

// ---------------------------------------------------------------------------
// Applicants
// ---------------------------------------------------------------------------

/** Step 1 of adding a CV by hand: a signed upload URL in the opening's folder. */
export async function prepareManualCvUpload(input: {
  slug: string;
  openingId: string;
  fileName: string;
  size: number;
  type: string;
}): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  const ctx = await getTenant(input.slug);
  if (!ctx || !can(ctx, "recruitment.manage") || !hasFeature(ctx, "recruitment")) {
    return { ok: false, message: "You don't have permission to do that." };
  }
  if (!z.uuid().safeParse(input.openingId).success) return { ok: false, message: "Unknown job." };
  if (!(CV_TYPES as readonly string[]).includes(input.type)) {
    return { ok: false, message: "Upload a PDF, Word document or photo (JPG or PNG)." };
  }
  if (input.size <= 0 || input.size > CV_MAX_BYTES) {
    return { ok: false, message: "CVs can be up to 5 MB." };
  }
  const safe =
    input.fileName
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-80) || "cv";
  const path = `${ctx.company.id}/${input.openingId}/${randomUUID()}-${safe}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(CV_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[recruitment] signed upload failed", { message: error?.message });
    return { ok: false, message: "We couldn't prepare the upload. Please try again." };
  }
  return { ok: true, path, url: data.signedUrl };
}

export async function addApplicant(_prev: FormState, formData: FormData) {
  let createdId: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: manualApplicantSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "recruitment");
      if (data.cvPath && !data.cvPath.startsWith(`${ctx.company.id}/${data.openingId}/`)) {
        throw new ActionError("Upload the CV again.");
      }
      const { data: row, error } = await supabase
        .from("applicants")
        .insert({
          company_id: ctx.company.id,
          opening_id: data.openingId,
          first_name: data.firstName,
          last_name: data.lastName,
          email: data.email,
          phone: data.phone,
          cv_path: data.cvPath,
          cv_name: data.cvPath ? data.cvName : null,
          source: "manual",
        })
        .select("id")
        .single();
      check(error, "add applicant");
      createdId = row!.id;
    },
  });
  if (createdId) redirect(`/w/${slugOf(formData)}/hiring/applicants/${createdId}?added=1`);
  return result;
}

export async function moveApplicant(_prev: FormState, formData: FormData) {
  const stage = String(formData.get("stage")) as ApplicantStage;
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: stageSchema,
    successMessage: `Moved to ${STAGES[stage]?.label ?? "the new stage"}.`,
    run: async ({ ctx, data, supabase }) => {
      const { data: row, error } = await supabase
        .from("applicants")
        .update({ stage: data.stage as ApplicantStage })
        .eq("company_id", ctx.company.id)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      check(error, "move applicant");
      if (!row) throw new ActionError("This applicant is no longer available.");
    },
  });
}

export async function rateApplicant(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: ratingSchema,
    successMessage: "Rating saved.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase
        .from("applicants")
        .update({ rating: data.rating === 0 ? null : data.rating })
        .eq("company_id", ctx.company.id)
        .eq("id", data.id);
      check(error, "rate applicant");
    },
  });
}

export async function addApplicantNote(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: noteSchema,
    successMessage: "Note added.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase.from("applicant_events").insert({
        company_id: ctx.company.id,
        applicant_id: data.id,
        event: "note",
        details: { text: data.text },
      });
      check(error, "add note");
    },
  });
}

/** Removes the applicant, their history and their CV (for example when they ask). */
export async function deleteApplicant(_prev: FormState, formData: FormData) {
  let openingId: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: idSchema,
    run: async ({ ctx, data, supabase }) => {
      const { data: row, error } = await supabase
        .from("applicants")
        .delete()
        .eq("company_id", ctx.company.id)
        .eq("id", data.id)
        .select("opening_id, cv_path")
        .maybeSingle();
      check(error, "delete applicant");
      if (!row) throw new ActionError("Hired applicants are kept with their staff record.");
      if (row.cv_path) {
        const { error: fileError } = await supabase.storage.from(CV_BUCKET).remove([row.cv_path]);
        if (fileError)
          console.error("[recruitment] CV removal failed", { message: fileError.message });
      }
      openingId = row.opening_id;
    },
  });
  if (openingId) redirect(`/w/${slugOf(formData)}/hiring/openings/${openingId}?deleted=1`);
  return result;
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------
export async function scheduleInterview(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: interviewSchema,
    successMessage: "Interview arranged. Interviewers have been told.",
    run: async ({ ctx, data, supabase }) => {
      const { error } = await supabase.rpc("schedule_interview", {
        p_applicant: data.id,
        p_at: zonedInstant(data.date, data.time, ctx.company.timezone),
        p_duration: data.duration,
        p_location: data.location as string,
        p_interviewers: data.interviewers,
      });
      check(error, "schedule interview");
    },
  });
}

export async function cancelInterview(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: idSchema,
    successMessage: "Interview cancelled.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("cancel_interview", { p_interview: data.id });
      check(error, "cancel interview");
    },
  });
}

/** Interviewers don't need the hiring permission: the database checks they were named. */
export async function recordFeedback(_prev: FormState, formData: FormData) {
  return workspaceAction({
    formData,
    schema: feedbackSchema,
    successMessage: "Feedback saved.",
    run: async ({ data, supabase }) => {
      const { error } = await supabase.rpc("record_interview_feedback", {
        p_interview: data.id,
        p_recommendation: data.recommendation,
        p_rating: data.rating as number,
        p_notes: data.notes as string,
      });
      check(error, "save feedback");
    },
  });
}

// ---------------------------------------------------------------------------
// Hiring
// ---------------------------------------------------------------------------
export async function hireApplicant(_prev: FormState, formData: FormData) {
  let employeeId: string | null = null;
  const result = await workspaceAction({
    formData,
    permission: "recruitment.manage",
    schema: hireSchema,
    run: async ({ ctx, data, supabase }) => {
      assertFeature(ctx, "recruitment");
      if (!can(ctx, "staff.manage")) {
        throw new ActionError("Adding staff needs permission to manage staff.");
      }
      const { data: id, error } = await supabase.rpc("hire_applicant", {
        p_applicant: data.id,
        p_start_date: data.startDate,
        p_job_title: data.jobTitle as string,
      });
      check(error, "hire applicant");
      employeeId = id;
    },
  });
  if (employeeId) redirect(`/w/${slugOf(formData)}/staff/${employeeId}?hired=1`);
  return result;
}
