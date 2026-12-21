/**
 * Hiring: job openings, applicants and interviews. Wording follows
 * PRODUCT_LANGUAGE_AND_POSITIONING.md ("staff", never "employees").
 */
import { formatDate } from "@/lib/dates";

export type ApplicantStage =
  "new" | "screening" | "interview" | "offer" | "hired" | "rejected" | "withdrawn";
export type OpeningStatus = "draft" | "open" | "closed";
export type Recommendation = "strong_yes" | "yes" | "no" | "strong_no";

type Tone = "neutral" | "warning" | "success" | "info" | "destructive" | "default";

export const HIRING_COPY = {
  title: "Hiring",
  description:
    "Post job openings, share the application link, and follow each applicant from their CV to their first day.",
  consent:
    "I agree that this business may keep my application and CV to consider me for this job and contact me about it.",
} as const;

export const OPENING_STATUS: Record<OpeningStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  open: { label: "Taking applications", tone: "success" },
  closed: { label: "Closed", tone: "info" },
};

/** Stages in the order an applicant moves through them. */
export const STAGES: Record<ApplicantStage, { label: string; tone: Tone; hint: string }> = {
  new: { label: "New", tone: "default", hint: "Not looked at yet" },
  screening: { label: "Shortlisted", tone: "neutral", hint: "Worth a closer look" },
  interview: { label: "Interview", tone: "warning", hint: "Being interviewed" },
  offer: { label: "Offer made", tone: "info", hint: "Waiting for their answer" },
  hired: { label: "Hired", tone: "success", hint: "Now on your staff" },
  rejected: { label: "Not selected", tone: "destructive", hint: "Not going ahead" },
  withdrawn: { label: "Withdrew", tone: "neutral", hint: "They pulled out" },
};

/** Stages an applicant can be moved to by hand (Hired goes through the Hire button). */
export const MOVABLE_STAGES: ApplicantStage[] = [
  "new",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
];
export const ACTIVE_STAGES: ApplicantStage[] = ["new", "screening", "interview", "offer"];

export const RECOMMENDATIONS: Record<Recommendation, { label: string; tone: Tone }> = {
  strong_yes: { label: "Definitely hire", tone: "success" },
  yes: { label: "Hire", tone: "success" },
  no: { label: "Don't hire", tone: "destructive" },
  strong_no: { label: "Definitely not", tone: "destructive" },
};

export const SOURCES = { link: "Applied online", manual: "Added by hand" } as const;

/** CVs: the storage bucket allows these types up to 5 MB. */
export const CV_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
] as const;
export const CV_MAX_BYTES = 5 * 1024 * 1024;
export const CV_HINT = "PDF, Word document or photo, up to 5 MB.";

/** One line for an applicant's history. */
export function describeApplicantEvent(event: string, details: Record<string, unknown>): string {
  const stage = (s: unknown) => STAGES[s as ApplicantStage]?.label ?? String(s);
  switch (event) {
    case "applied":
      return "Applied through the application link";
    case "added":
      return "Added by hand";
    case "stage_changed":
      return `Moved from ${stage(details.from)} to ${stage(details.to)}`;
    case "rated":
      return details.rating ? `Rated ${details.rating} out of 5` : "Rating removed";
    case "interview_scheduled":
      return `Interview arranged for ${
        typeof details.at === "string" ? formatDate(details.at.slice(0, 10)) : "a later date"
      }`;
    case "interview_cancelled":
      return "Interview cancelled";
    case "feedback":
      return `Interview feedback: ${
        RECOMMENDATIONS[details.recommendation as Recommendation]?.label ?? "recorded"
      }`;
    case "hired":
      return "Hired and added to staff";
    case "note":
      return typeof details.text === "string" ? details.text : "Note";
    default:
      return "Updated";
  }
}
