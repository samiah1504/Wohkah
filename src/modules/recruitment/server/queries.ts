import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/lib/tenancy";
import type { ApplicantStage, OpeningStatus, Recommendation } from "@/lib/copy/recruitment";
import type { EmploymentType } from "@/lib/copy/staff";

const UUID = /^[0-9a-f-]{36}$/;
const CV_BUCKET = "applicant-cvs";

function fail(what: string, error: { code?: string }): never {
  console.error(`[recruitment] ${what} failed`, { code: error.code });
  throw new Error(`Could not load ${what}.`);
}

export type OpeningRow = {
  id: string;
  title: string;
  status: OpeningStatus;
  employment_type: EmploymentType;
  location: string | null;
  closing_date: string | null;
  opened_at: string | null;
  created_at: string;
  branch: { name: string } | null;
  counts: Partial<Record<ApplicantStage, number>>;
  total: number;
};

/** Job openings with how many applicants are at each stage. */
export async function listOpenings(ctx: TenantContext): Promise<OpeningRow[]> {
  const supabase = await createClient();
  const [{ data, error }, { data: stages, error: stageError }] = await Promise.all([
    supabase
      .from("job_openings")
      .select(
        "id, title, status, employment_type, location, closing_date, opened_at, created_at, branch:branches(name)",
      )
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false }),
    supabase.from("applicants").select("opening_id, stage").eq("company_id", ctx.company.id),
  ]);
  if (error) fail("job openings", error);
  if (stageError) fail("applicants", stageError);
  return data.map((o) => {
    const counts: Partial<Record<ApplicantStage, number>> = {};
    let total = 0;
    for (const a of stages) {
      if (a.opening_id !== o.id) continue;
      counts[a.stage] = (counts[a.stage] ?? 0) + 1;
      total++;
    }
    return { ...(o as unknown as Omit<OpeningRow, "counts" | "total">), counts, total };
  });
}

export async function getOpening(ctx: TenantContext, id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_openings")
    .select(
      "id, title, status, branch_id, employment_type, location, description, salary_text, closing_date, ask_cover_letter, public_token, opened_at, created_at",
    )
    .eq("company_id", ctx.company.id)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("job opening", error);
  return data ? { ...data, status: data.status as OpeningStatus } : null;
}

export type ApplicantRow = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  stage: ApplicantStage;
  rating: number | null;
  source: "link" | "manual";
  created_at: string;
  cv_path: string | null;
};

export async function listApplicants(ctx: TenantContext, openingId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applicants")
    .select("id, first_name, last_name, email, phone, stage, rating, source, created_at, cv_path")
    .eq("company_id", ctx.company.id)
    .eq("opening_id", openingId)
    .order("created_at", { ascending: false });
  if (error) fail("applicants", error);
  return data as ApplicantRow[];
}

export type InterviewRow = {
  id: string;
  scheduled_at: string;
  duration_minutes: number;
  location: string | null;
  interviewer_member_ids: string[];
  status: "scheduled" | "done" | "cancelled";
};

export type FeedbackRow = {
  id: string;
  interview_id: string;
  member_id: string;
  recommendation: Recommendation;
  rating: number | null;
  notes: string | null;
  updated_at: string;
};

/**
 * One applicant with their history, interviews and feedback. Interviewers
 * without the hiring permission see only their own feedback (RLS).
 */
export async function getApplicant(ctx: TenantContext, id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applicants")
    .select(
      "id, opening_id, first_name, last_name, email, phone, cover_letter, cv_path, cv_name, source, stage, rating, consent_at, employee_id, created_at, opening:job_openings(id, title, branch_id)",
    )
    .eq("company_id", ctx.company.id)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("applicant", error);
  if (!data) return null;
  const [events, interviews, feedback, cvUrl] = await Promise.all([
    supabase
      .from("applicant_events")
      .select("id, event, details, created_at")
      .eq("applicant_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("interviews")
      .select("id, scheduled_at, duration_minutes, location, interviewer_member_ids, status")
      .eq("applicant_id", id)
      .order("scheduled_at"),
    supabase
      .from("interview_feedback")
      .select("id, interview_id, member_id, recommendation, rating, notes, updated_at")
      .eq("applicant_id", id),
    data.cv_path
      ? supabase.storage.from(CV_BUCKET).createSignedUrl(data.cv_path, 300, {
          download: data.cv_name ?? true,
        })
      : Promise.resolve(null),
  ]);
  if (events.error) fail("applicant history", events.error);
  if (interviews.error) fail("interviews", interviews.error);
  if (feedback.error) fail("interview feedback", feedback.error);
  return {
    ...data,
    opening: data.opening as unknown as { id: string; title: string; branch_id: string | null },
    events: events.data as {
      id: number;
      event: string;
      details: Record<string, unknown>;
      created_at: string;
    }[],
    interviews: interviews.data as InterviewRow[],
    feedback: feedback.data as FeedbackRow[],
    cvUrl: cvUrl && !cvUrl.error ? cvUrl.data.signedUrl : null,
  };
}

/** Interviews the signed-in member takes part in (for interviewers without the hiring permission). */
export async function myInterviews(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interviews")
    .select(
      "id, scheduled_at, duration_minutes, location, status, applicant:applicants(id, first_name, last_name, stage, opening:job_openings(title))",
    )
    .eq("company_id", ctx.company.id)
    .contains("interviewer_member_ids", [ctx.memberId])
    .neq("status", "cancelled")
    .order("scheduled_at");
  if (error) fail("interviews", error);
  return data.map((i) => ({
    ...i,
    applicant: i.applicant as unknown as {
      id: string;
      first_name: string;
      last_name: string;
      stage: ApplicantStage;
      opening: { title: string } | null;
    },
  }));
}

/** Active members who can be named as interviewers, with their names. */
export async function interviewerOptions(ctx: TenantContext) {
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("company_members")
    .select("id, user_id")
    .eq("company_id", ctx.company.id)
    .eq("status", "active");
  if (error) fail("members", error);
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in(
      "id",
      members.map((m) => m.user_id),
    );
  if (profileError) fail("member names", profileError);
  const names = new Map(profiles.map((p) => [p.id, p.full_name]));
  return members
    .map((m) => ({ id: m.id, name: names.get(m.user_id) || "Unnamed member" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function branchOptions(ctx: TenantContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id, name")
    .eq("company_id", ctx.company.id)
    .is("archived_at", null)
    .order("name");
  if (error) fail("branches", error);
  return data;
}
