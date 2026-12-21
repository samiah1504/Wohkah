import { z } from "zod";
import { FIELD_TYPES, MAP_TARGETS, type FormFieldType } from "@/lib/copy/forms";
import { DEFAULT_COUNTRY, toE164 } from "@/lib/phone";

const uuid = z.uuid();
const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid().nullable());

const fieldTypes = Object.keys(FIELD_TYPES) as [FormFieldType];
const targets = Object.keys(MAP_TARGETS) as [string];

export const formFieldSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, "Every question needs a label.")
      .max(200, "That label is too long."),
    help: z
      .string()
      .trim()
      .max(500)
      .nullish()
      .transform((v) => (v ? v : null)),
    type: z.enum(fieldTypes),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    mapsTo: z
      .enum(targets)
      .nullish()
      .transform((v) => v ?? null),
  })
  .superRefine((f, ctx) => {
    if (FIELD_TYPES[f.type].hasOptions && new Set(f.options).size < 2) {
      ctx.addIssue({
        code: "custom",
        message: `"${f.label}" needs at least two different choices.`,
      });
    }
    if (f.mapsTo) {
      const target = MAP_TARGETS[f.mapsTo]!;
      if (target.type !== f.type) {
        ctx.addIssue({
          code: "custom",
          message: `"${f.label}" saves to ${target.label.toLowerCase()}, so it must be a "${FIELD_TYPES[target.type].label}" question.`,
        });
      }
      if (target.options && JSON.stringify(target.options) !== JSON.stringify(f.options)) {
        ctx.addIssue({ code: "custom", message: `"${f.label}" must keep its standard choices.` });
      }
    }
  })
  .transform((f) => ({ ...f, options: FIELD_TYPES[f.type].hasOptions ? f.options : [] }));
export type FormFieldInput = z.input<typeof formFieldSchema>;

export const formSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Give the form a name.").max(120, "That name is too long."),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : null)),
  isPrivate: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
  starterKey: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(
      z
        .string()
        .regex(/^[a-z0-9_]{1,40}$/)
        .nullable(),
    ),
  fields: z
    .string()
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "The form couldn't be read. Reload and try again.",
        });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(formFieldSchema)
        .min(1, "Add at least one question.")
        .max(60, "A form can have up to 60 questions.")
        .superRefine((fields, ctx) => {
          const seen = new Set<string>();
          for (const f of fields) {
            if (!f.mapsTo) continue;
            if (seen.has(f.mapsTo)) {
              ctx.addIssue({
                code: "custom",
                message: `Only one question can save to ${MAP_TARGETS[f.mapsTo]!.label.toLowerCase()}.`,
              });
            }
            seen.add(f.mapsTo);
          }
        }),
    ),
});

export const assignSchema = z.object({
  formId: uuid,
  employeeIds: z
    .string()
    .transform((s) => s.split(",").filter(Boolean))
    .pipe(z.array(uuid).min(1, "Choose at least one staff member.").max(200)),
  dueDate: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
    ),
});

export const reviewSchema = z.object({
  id: uuid,
  approve: z.enum(["true", "false"]).transform((v) => v === "true"),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const idSchema = z.object({ id: uuid });

/** A snapshot field, as stored on an assignment. */
export type SnapshotField = {
  id: string;
  label: string;
  help: string | null;
  type: FormFieldType;
  required: boolean;
  options: string[];
  maps_to: string | null;
};

export type Answer = string | string[] | boolean;

/**
 * Read answers from a submitted form (FormData keys `f:<fieldId>`), checking
 * them against the fields as sent. The database checks again.
 */
export function readAnswers(
  fields: SnapshotField[],
  formData: FormData,
): { answers: Record<string, Answer>; errors: Record<string, string> } {
  const answers: Record<string, Answer> = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const key = `f:${f.id}`;
    if (f.type === "multi_choice") {
      const values = formData
        .getAll(key)
        .map(String)
        .filter((v) => f.options.includes(v));
      if (values.length) answers[f.id] = values;
      else if (f.required) errors[key] = "Choose at least one.";
      continue;
    }
    const raw = String(formData.get(key) ?? "").trim();
    if (!raw) {
      if (f.required) errors[key] = "Please answer this question.";
      continue;
    }
    if (f.type === "yes_no") {
      answers[f.id] = raw === "yes";
      continue;
    }
    const limit = f.type === "long_text" ? 4000 : 300;
    if (raw.length > limit) errors[key] = "That answer is too long.";
    else if (f.type === "single_choice" && !f.options.includes(raw))
      errors[key] = "Choose one of the options.";
    else if (f.type === "number" && !/^-?\d{1,12}(\.\d{1,4})?$/.test(raw.replace(/,/g, "")))
      errors[key] = "Enter a number.";
    else if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) errors[key] = "Choose a date.";
    else if (f.type === "phone" && !toE164(DEFAULT_COUNTRY, raw))
      errors[key] = "Enter a valid phone number, for example 0803 123 4567 or +44 20 7946 0000.";
    else if (f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw))
      errors[key] = "Enter a valid email address.";
    else if (f.maps_to === "bank_account_number" && !/^\d{6,20}$/.test(raw.replace(/\s/g, "")))
      errors[key] = "Enter the account number using digits only.";
    // Phone numbers are stored in international format, like the rest of the staff record.
    answers[f.id] =
      f.type === "number"
        ? raw.replace(/,/g, "")
        : f.type === "phone"
          ? (toE164(DEFAULT_COUNTRY, raw) ?? raw)
          : raw;
  }
  return { answers, errors };
}
