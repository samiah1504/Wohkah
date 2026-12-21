import { z } from "zod";
import { toE164 } from "@/lib/phone";
import { EMPLOYMENT_TYPES } from "@/lib/copy/staff";
import { MOVABLE_STAGES, RECOMMENDATIONS, type Recommendation } from "@/lib/copy/recruitment";

const keys = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as [keyof T & string];

const optionalText = (max: number, label = "This") =>
  z
    .string()
    .trim()
    .max(max, `${label} is too long.`)
    .optional()
    .transform((v) => (v ? v : null));

const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid().nullable());

const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.")
      .nullable(),
  );

export const idSchema = z.object({ id: z.uuid() });

export const openingSchema = z.object({
  id: optionalUuid,
  title: z.string().trim().min(2, "Enter the job title.").max(120, "That title is too long."),
  branchId: optionalUuid,
  employmentType: z.enum(keys(EMPLOYMENT_TYPES)),
  location: optionalText(120, "The location"),
  salaryText: optionalText(120, "The pay"),
  closingDate: optionalDate,
  description: z.string().trim().max(20000, "The description is too long.").default(""),
  askCoverLetter: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
});

export const openingStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["draft", "open", "closed"]),
});

/** Name, email and phone: shared by the public form and adding someone by hand. */
const personFields = {
  firstName: z.string().trim().min(1, "Enter a first name.").max(60, "That name is too long."),
  lastName: z.string().trim().min(1, "Enter a last name.").max(60, "That name is too long."),
  phoneCountry: z.string().trim().length(2).default("NG"),
  phone: z
    .string()
    .trim()
    .max(32)
    .optional()
    .transform((v) => (v ? v : null)),
};

function withPhone<T extends { phoneCountry: string; phone: string | null }>(
  d: T,
  ctx: z.RefinementCtx,
): Omit<T, "phoneCountry"> {
  const { phoneCountry, ...rest } = d;
  if (!d.phone) return rest;
  const phone = toE164(phoneCountry, d.phone);
  if (!phone) {
    ctx.addIssue({
      code: "custom",
      path: ["phone"],
      message: "Enter a valid phone number for the country you picked.",
    });
    return z.NEVER;
  }
  return { ...rest, phone };
}

const cvFields = {
  cvPath: z
    .string()
    .max(400)
    .optional()
    .transform((v) => (v ? v : null)),
  cvName: optionalText(150),
};

export const manualApplicantSchema = z
  .object({
    openingId: z.uuid(),
    ...personFields,
    email: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v.toLowerCase() : null))
      .pipe(z.email("Enter a valid email address.").nullable()),
    ...cvFields,
  })
  .transform(withPhone);

export const applySchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    ...personFields,
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
    coverLetter: optionalText(6000, "Your message"),
    ...cvFields,
    consent: z.literal("on", { error: "Please agree so the business can consider you." }),
    /** Honeypot: people never see or fill this field. */
    website: z.string().max(0).optional(),
  })
  .transform(withPhone);

export const stageSchema = z.object({
  id: z.uuid(),
  stage: z.enum(MOVABLE_STAGES as [string, ...string[]]),
});

export const ratingSchema = z.object({
  id: z.uuid(),
  rating: z.coerce.number().int().min(0).max(5),
});

export const noteSchema = z.object({
  id: z.uuid(),
  text: z.string().trim().min(1, "Write a note.").max(2000, "That note is too long."),
});

export const interviewSchema = z.object({
  id: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time."),
  duration: z.coerce.number().int().min(5).max(480).default(30),
  location: optionalText(300, "The location"),
  interviewers: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : []))
    .pipe(z.array(z.uuid()).max(10, "Choose up to 10 interviewers.")),
});

export const feedbackSchema = z.object({
  id: z.uuid(),
  recommendation: z.enum(keys(RECOMMENDATIONS) as [Recommendation, ...Recommendation[]], {
    error: "Choose your recommendation.",
  }),
  rating: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().min(1).max(5).nullable()),
  notes: optionalText(4000, "Your notes"),
});

export const hireSchema = z.object({
  id: z.uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
  jobTitle: optionalText(100, "That job title"),
});
