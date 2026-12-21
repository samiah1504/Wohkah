"use server";

import { redirect } from "next/navigation";
import { prepareCvUpload, submitApplication } from "@/lib/applications";
import { echoValues, errorState, fieldErrorsFrom, type FormState } from "@/lib/forms";
import { RATE_LIMITS, hitRateLimit, rateLimitMessage } from "@/lib/rate-limit";
import { hashIdentifier, requestMeta } from "@/lib/request-meta";
import { applySchema } from "../schemas";

/**
 * Public job applications. No account is involved, so every request is
 * rate-limited before it reaches src/lib/applications (the only code allowed
 * to use the service role for this).
 */

async function ipSubject(): Promise<string> {
  const { ip } = await requestMeta();
  return hashIdentifier(ip ?? "unknown");
}

/** Step 1: a one-time upload URL for the applicant's CV. */
export async function prepareApplicationCv(input: {
  token: string;
  fileName: string;
  size: number;
  type: string;
}): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  const rl = await hitRateLimit(RATE_LIMITS.cvUploadByIp, await ipSubject());
  if (!rl.allowed) return { ok: false, message: rateLimitMessage(rl.retryAfterSeconds) };
  return prepareCvUpload(String(input.token), {
    name: String(input.fileName).slice(0, 200),
    size: Number(input.size),
    type: String(input.type),
  });
}

/** Step 2: send the application. */
export async function applyForJob(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = echoValues(formData);
  const parsed = applySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    // A filled-in honeypot is treated like any other invalid form, without saying why.
    return errorState("Check the highlighted fields.", {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    });
  }
  const d = parsed.data;
  for (const [rule, subject] of [
    [RATE_LIMITS.applyByIp, await ipSubject()],
    [RATE_LIMITS.applyByEmail, hashIdentifier(d.email)],
  ] as const) {
    const rl = await hitRateLimit(rule, subject);
    if (!rl.allowed) return errorState(rateLimitMessage(rl.retryAfterSeconds), { values });
  }
  const result = await submitApplication({
    token: d.token,
    firstName: d.firstName,
    lastName: d.lastName,
    email: d.email,
    phone: d.phone,
    coverLetter: d.coverLetter,
    cvPath: d.cvPath,
    cvName: d.cvPath ? d.cvName : null,
  });
  if (!result.ok) {
    const message = {
      closed: "This job is no longer taking applications.",
      duplicate: "You've already applied for this job with this email address.",
      cv: "Your CV didn't upload properly. Please choose it again.",
      error: "We couldn't send your application. Please try again.",
    }[result.reason];
    return errorState(message, { values });
  }
  redirect(`/apply/${d.token}?sent=1`);
}
