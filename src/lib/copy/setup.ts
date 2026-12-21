/**
 * New staff setup: the checklist a new staff member and their manager work
 * through in the first days. Customer-facing wording lives here
 * (PRODUCT_LANGUAGE_AND_POSITIONING.md: "New staff setup", "Getting started",
 * never "onboarding").
 */
import type { DocumentCategory } from "./staff";

export type SetupItemOwner = "staff" | "manager";
export type SetupItemKind = "task" | "document" | "contract" | "job_description" | "form";
export type SetupItemStatus = "pending" | "submitted" | "done" | "skipped";
export type SetupStatus = "in_progress" | "completed" | "cancelled";

export const SETUP_COPY = {
  title: "New staff setup",
  description:
    "A checklist for each new staff member's first days: what they need to do, what their manager needs to do, and the documents to collect.",
  templatesTitle: "Setup checklists",
  templatesDescription:
    "Reusable checklists. Choose one when you start a new staff member's setup; you can change their copy afterwards.",
  staffTab: "Setup",
  portalTab: "Getting started",
} as const;

export const SETUP_ITEM_KIND: Record<SetupItemKind, { label: string; hint: string }> = {
  task: { label: "Task", hint: "Something to do, ticked off by hand." },
  document: {
    label: "Document to upload",
    hint: "The staff member uploads it from the staff portal; a manager checks it.",
  },
  contract: {
    label: "Sign the employment contract",
    hint: "Ticks itself when their contract is signed by both sides.",
  },
  job_description: {
    label: "Confirm the job description",
    hint: "Ticks itself when they confirm their job description.",
  },
  form: {
    label: "Fill in a form",
    hint: "They fill it in from the staff portal; it ticks itself when you approve the answers.",
  },
};

export const SETUP_ITEM_OWNER: Record<SetupItemOwner, string> = {
  staff: "New staff member",
  manager: "Manager",
};

export const SETUP_ITEM_STATUS: Record<
  SetupItemStatus,
  { label: string; tone: "neutral" | "warning" | "success" | "info" }
> = {
  pending: { label: "To do", tone: "neutral" },
  submitted: { label: "Waiting for review", tone: "warning" },
  done: { label: "Done", tone: "success" },
  skipped: { label: "Not needed", tone: "info" },
};

export const SETUP_STATUS: Record<SetupStatus, string> = {
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** "Due 3 days after they start", for template items. */
export function describeOffset(days: number | null): string {
  if (days === null) return "No due date";
  if (days === 0) return "Due on their first day";
  if (days < 0) return `Due ${-days} day${days === -1 ? "" : "s"} before they start`;
  return `Due ${days} day${days === 1 ? "" : "s"} after they start`;
}

export type StarterSetupItem = {
  title: string;
  details?: string;
  owner: SetupItemOwner;
  kind: Exclude<SetupItemKind, "form">;
  dueOffsetDays: number | null;
  documentCategory?: DocumentCategory;
  required?: boolean;
};

export type StarterSetup = {
  key: string;
  name: string;
  description: string;
  items: StarterSetupItem[];
};

/**
 * Starter checklists. A business copies one and changes it to suit; the
 * copy is theirs. Written for small Nigerian businesses.
 */
export const STARTER_SETUPS: StarterSetup[] = [
  {
    key: "standard",
    name: "Standard new staff setup",
    description: "For most new staff: documents, contract, job description and a proper welcome.",
    items: [
      {
        title: "Prepare their work tools",
        details: "Uniform, phone line, keys, computer or anything else they need on day one.",
        owner: "manager",
        kind: "task",
        dueOffsetDays: -1,
      },
      {
        title: "Upload a valid ID card",
        details:
          "National ID (NIN slip), driver's licence, voter's card or international passport.",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 3,
        documentCategory: "id_document",
      },
      {
        title: "Upload your guarantor form",
        details: "Filled in and signed by your guarantor.",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 14,
        documentCategory: "guarantor",
      },
      {
        title: "Sign your employment contract",
        owner: "staff",
        kind: "contract",
        dueOffsetDays: 7,
      },
      {
        title: "Read and confirm your job description",
        owner: "staff",
        kind: "job_description",
        dueOffsetDays: 7,
      },
      {
        title: "Introduce them to the team",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 0,
      },
      {
        title: "Read the staff handbook and workplace rules",
        owner: "staff",
        kind: "task",
        dueOffsetDays: 7,
      },
      {
        title: "Check in after their first month",
        details: "A short conversation: how is it going, what do they need?",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 30,
        required: false,
      },
    ],
  },
  {
    key: "shop",
    name: "Shop and sales staff",
    description: "For shop attendants, cashiers and sales staff who handle cash or stock.",
    items: [
      {
        title: "Upload a valid ID card",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 3,
        documentCategory: "id_document",
      },
      {
        title: "Upload your guarantor form",
        details: "Filled in and signed by your guarantor.",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 7,
        documentCategory: "guarantor",
      },
      {
        title: "Sign your employment contract",
        owner: "staff",
        kind: "contract",
        dueOffsetDays: 7,
      },
      {
        title: "Read and confirm your job description",
        owner: "staff",
        kind: "job_description",
        dueOffsetDays: 7,
      },
      {
        title: "Show them the till, stock count and closing routine",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 1,
      },
      {
        title: "Give them their uniform and name tag",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 0,
      },
      {
        title: "Read the cash handling rules",
        owner: "staff",
        kind: "task",
        dueOffsetDays: 3,
      },
    ],
  },
  {
    key: "driver",
    name: "Driver",
    description: "For drivers and dispatch riders.",
    items: [
      {
        title: "Upload your driver's licence",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 0,
        documentCategory: "id_document",
      },
      {
        title: "Upload your guarantor form",
        owner: "staff",
        kind: "document",
        dueOffsetDays: 7,
        documentCategory: "guarantor",
      },
      {
        title: "Sign your employment contract",
        owner: "staff",
        kind: "contract",
        dueOffsetDays: 7,
      },
      {
        title: "Hand over the vehicle and its papers",
        details: "Record the vehicle's condition and mileage.",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 0,
      },
      {
        title: "Ride along on the usual routes",
        owner: "manager",
        kind: "task",
        dueOffsetDays: 3,
        required: false,
      },
    ],
  },
];

export function starterSetup(key: string): StarterSetup | undefined {
  return STARTER_SETUPS.find((s) => s.key === key);
}
