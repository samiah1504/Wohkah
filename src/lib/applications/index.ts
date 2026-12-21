import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { CV_MAX_BYTES, CV_TYPES } from "@/lib/copy/recruitment";

/**
 * Public job applications (allow-listed for the service-role client; see
 * SECURITY.md "Public job applications").
 *
 * People applying for a job have no account, so the database functions that
 * read an opening by its link and record an application are callable by the
 * service role only. This module is the only caller. Callers must rate-limit
 * before using it. It never reads or writes anything except:
 *  - the opening behind one application link (public_job_opening),
 *  - a signed upload URL for one CV under that opening's folder,
 *  - one new application (submit_application, which re-checks everything).
 */

const CV_BUCKET = "applicant-cvs";
const TOKEN = /^[a-f0-9]{64}$/;

export type PublicOpening = {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  employmentType: string;
  location: string | null;
  description: string;
  salaryText: string | null;
  closingDate: string | null;
  askCoverLetter: boolean;
};

/** The opening behind an application link, or null if it isn't taking applications. */
export async function getPublicOpening(token: string): Promise<PublicOpening | null> {
  if (!TOKEN.test(token)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("public_job_opening", { p_token: token });
  if (error) {
    console.error("[applications] opening lookup failed", { code: error.code });
    return null;
  }
  const o = data?.[0];
  if (!o) return null;
  return {
    id: o.id,
    companyId: o.company_id,
    companyName: o.company_name,
    title: o.title,
    employmentType: o.employment_type,
    location: o.location,
    description: o.description,
    salaryText: o.salary_text,
    closingDate: o.closing_date,
    askCoverLetter: o.ask_cover_letter,
  };
}

function safeFileName(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-80) || "cv"
  );
}

/** A one-time upload URL for a CV, in the opening's own folder. */
export async function prepareCvUpload(
  token: string,
  file: { name: string; size: number; type: string },
): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  if (!(CV_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, message: "Upload your CV as a PDF, Word document or photo (JPG or PNG)." };
  }
  if (file.size <= 0 || file.size > CV_MAX_BYTES) {
    return { ok: false, message: "Your CV can be up to 5 MB." };
  }
  const opening = await getPublicOpening(token);
  if (!opening) return { ok: false, message: "This job is no longer taking applications." };
  const path = `${opening.companyId}/${opening.id}/${randomUUID()}-${safeFileName(file.name)}`;
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(CV_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[applications] signed upload failed", { message: error?.message });
    return { ok: false, message: "We couldn't prepare the upload. Please try again." };
  }
  return { ok: true, path, url: data.signedUrl };
}

export type ApplicationInput = {
  token: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  coverLetter: string | null;
  cvPath: string | null;
  cvName: string | null;
};

/** Records the application. The database checks the link, the CV's folder and duplicates. */
export async function submitApplication(
  input: ApplicationInput,
): Promise<{ ok: true } | { ok: false; reason: "closed" | "duplicate" | "cv" | "error" }> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("submit_application", {
    p_token: input.token,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_email: input.email,
    p_phone: input.phone as string,
    p_cover_letter: input.coverLetter as string,
    p_cv_path: input.cvPath as string,
    p_cv_name: input.cvName as string,
  });
  if (!error) return { ok: true };
  const message = error.message ?? "";
  if (message.includes("opening_closed")) return { ok: false, reason: "closed" };
  if (message.includes("already_applied") || error.code === "23505") {
    return { ok: false, reason: "duplicate" };
  }
  if (message.includes("cv_not_found")) return { ok: false, reason: "cv" };
  console.error("[applications] submit failed", { code: error.code });
  return { ok: false, reason: "error" };
}
