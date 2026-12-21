import { z } from "zod";
import { DOCUMENT_CATEGORIES } from "@/lib/copy/staff";

const uuid = z.uuid();
const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid().nullable());
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");

const categories = Object.keys(DOCUMENT_CATEGORIES) as [keyof typeof DOCUMENT_CATEGORIES];

/** One checklist line, as edited in the template editor. */
export const templateItemSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Every item needs a title.")
      .max(150, "That title is too long."),
    details: z
      .string()
      .trim()
      .max(1000)
      .nullish()
      .transform((v) => (v ? v : null)),
    owner: z.enum(["staff", "manager"]),
    kind: z.enum(["task", "document", "contract", "job_description", "form"]),
    formId: z.uuid().nullish(),
    dueOffsetDays: z
      .number()
      .int()
      .min(-60, "Due dates can be up to 60 days before they start.")
      .max(365, "Due dates can be up to a year after they start.")
      .nullable(),
    documentCategory: z.enum(categories).nullish(),
    required: z.boolean(),
  })
  .refine((i) => i.kind !== "form" || i.formId, {
    message: "Choose which form each form item uses.",
  })
  .transform((i) => ({
    ...i,
    // Documents are always uploaded by the staff member; other kinds don't need a category.
    owner: i.kind !== "task" ? ("staff" as const) : i.owner,
    documentCategory: i.kind === "document" ? (i.documentCategory ?? "other") : null,
    formId: i.kind === "form" ? (i.formId ?? null) : null,
  }));
export type TemplateItemInput = z.input<typeof templateItemSchema>;

export const setupTemplateSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Give the checklist a name.").max(120, "That name is too long."),
  description: optionalText(500),
  items: z
    .string()
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "The checklist couldn't be read. Reload and try again.",
        });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(templateItemSchema)
        .min(1, "Add at least one item to the checklist.")
        .max(60, "A checklist can have up to 60 items."),
    ),
});

export const startSetupSchema = z.object({
  employeeId: uuid,
  templateId: optionalUuid,
  startDate: isoDate,
  title: optionalText(120),
});

export const setupItemSchema = z.object({
  setupId: uuid,
  title: z.string().trim().min(1, "Give the item a title.").max(150, "That title is too long."),
  details: optionalText(1000),
  owner: z.enum(["staff", "manager"]),
  kind: z.enum(["task", "document"]),
  dueDate: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(isoDate.nullable()),
  documentCategory: z.enum(categories).optional(),
  required: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
});

export const itemStatusSchema = z.object({
  id: uuid,
  status: z.enum(["pending", "done", "skipped"]),
  note: optionalText(500),
});

export const idSchema = z.object({ id: uuid });

export const submitDocumentSchema = z.object({
  itemId: uuid,
  path: z.string().min(10).max(400),
  name: z.string().trim().min(1, "Give the document a name.").max(150),
});
