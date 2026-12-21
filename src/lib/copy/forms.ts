/**
 * Forms the business builds and staff fill in. Wording follows
 * PRODUCT_LANGUAGE_AND_POSITIONING.md.
 */
import { GENDERS } from "./staff";

export type FormFieldType =
  | "short_text"
  | "long_text"
  | "number"
  | "date"
  | "single_choice"
  | "multi_choice"
  | "yes_no"
  | "phone"
  | "email";

export type FormAssignmentStatus = "pending" | "submitted" | "approved" | "returned" | "cancelled";

export const FORMS_COPY = {
  title: "Forms",
  description:
    "Forms your staff fill in from the staff portal, such as their personal details or guarantor details. You check the answers before anything is saved to their record.",
  libraryTitle: "Your forms",
  portalTab: "Forms",
} as const;

export const FIELD_TYPES: Record<FormFieldType, { label: string; hasOptions?: boolean }> = {
  short_text: { label: "Short answer" },
  long_text: { label: "Long answer" },
  number: { label: "Number" },
  date: { label: "Date" },
  single_choice: { label: "Choose one", hasOptions: true },
  multi_choice: { label: "Choose any", hasOptions: true },
  yes_no: { label: "Yes or no" },
  phone: { label: "Phone number" },
  email: { label: "Email address" },
};

export const ASSIGNMENT_STATUS: Record<
  FormAssignmentStatus,
  {
    label: string;
    staffLabel: string;
    tone: "neutral" | "warning" | "success" | "info" | "destructive";
  }
> = {
  pending: { label: "Waiting for the staff member", staffLabel: "To fill in", tone: "neutral" },
  submitted: { label: "Waiting for review", staffLabel: "Sent, being checked", tone: "warning" },
  approved: { label: "Approved", staffLabel: "Approved", tone: "success" },
  returned: { label: "Sent back", staffLabel: "Please update and send again", tone: "destructive" },
  cancelled: { label: "Withdrawn", staffLabel: "Withdrawn", tone: "info" },
};

/** Staff record fields a form field can fill in when approved, and the field type each needs. */
export const MAP_TARGETS: Record<
  string,
  { label: string; type: FormFieldType; private: boolean; options?: string[] }
> = {
  phone: { label: "Phone number", type: "phone", private: false },
  date_of_birth: { label: "Date of birth", type: "date", private: true },
  gender: {
    label: "Gender",
    type: "single_choice",
    private: true,
    options: Object.values(GENDERS),
  },
  address_line1: { label: "Home address", type: "short_text", private: true },
  address_line2: { label: "Home address (line 2)", type: "short_text", private: true },
  city: { label: "Town or city", type: "short_text", private: true },
  state: { label: "State", type: "short_text", private: true },
  emergency_name: { label: "Emergency contact name", type: "short_text", private: true },
  emergency_phone: { label: "Emergency contact phone", type: "phone", private: true },
  emergency_relationship: {
    label: "Emergency contact relationship",
    type: "short_text",
    private: true,
  },
  kin_name: { label: "Next of kin name", type: "short_text", private: true },
  kin_phone: { label: "Next of kin phone", type: "phone", private: true },
  kin_relationship: { label: "Next of kin relationship", type: "short_text", private: true },
  bank_name: { label: "Bank name", type: "short_text", private: true },
  bank_account_number: { label: "Account number", type: "short_text", private: true },
  bank_account_name: { label: "Account name", type: "short_text", private: true },
  tin: { label: "Tax ID (TIN)", type: "short_text", private: true },
  pension_pin: { label: "Pension PIN (RSA)", type: "short_text", private: true },
  pfa_name: { label: "Pension fund administrator", type: "short_text", private: true },
};
export type MapTarget = keyof typeof MAP_TARGETS;

export type StarterField = {
  label: string;
  type: FormFieldType;
  help?: string;
  required?: boolean;
  options?: string[];
  mapsTo?: MapTarget;
};
export type StarterForm = {
  key: string;
  name: string;
  description: string;
  isPrivate: boolean;
  fields: StarterField[];
};

const mapped = (mapsTo: MapTarget, extra: Partial<StarterField> = {}): StarterField => ({
  label: MAP_TARGETS[mapsTo]!.label,
  type: MAP_TARGETS[mapsTo]!.type,
  options: MAP_TARGETS[mapsTo]!.options,
  mapsTo,
  ...extra,
});

export const STARTER_FORMS: StarterForm[] = [
  {
    key: "staff_details",
    name: "Staff details",
    description:
      "Personal, emergency contact and bank details. Approved answers are saved to their staff record.",
    isPrivate: true,
    fields: [
      mapped("phone", { required: true }),
      mapped("date_of_birth", { required: true }),
      mapped("gender"),
      mapped("address_line1", { required: true }),
      mapped("city"),
      mapped("state"),
      mapped("emergency_name", { required: true }),
      mapped("emergency_phone", { required: true }),
      mapped("emergency_relationship"),
      mapped("kin_name"),
      mapped("kin_phone"),
      mapped("kin_relationship"),
      mapped("bank_name", { help: "The bank your salary should be paid into." }),
      mapped("bank_account_number", { help: "10 digits (NUBAN)." }),
      mapped("bank_account_name"),
      mapped("tin", { label: "Tax ID (TIN), if you have one" }),
      mapped("pension_pin", { label: "Pension PIN (RSA), if you have one" }),
      mapped("pfa_name"),
    ],
  },
  {
    key: "guarantor",
    name: "Guarantor details",
    description: "Who stands as guarantor for the staff member, and how to reach them.",
    isPrivate: true,
    fields: [
      { label: "Guarantor's full name", type: "short_text", required: true },
      { label: "Guarantor's phone number", type: "phone", required: true },
      { label: "Guarantor's email address", type: "email" },
      { label: "Guarantor's home address", type: "long_text", required: true },
      { label: "Guarantor's occupation and workplace", type: "short_text", required: true },
      { label: "How are you related?", type: "short_text", required: true },
      { label: "How many years have they known you?", type: "number" },
    ],
  },
  {
    key: "uniform",
    name: "Uniform and equipment",
    description: "Sizes and the items each new staff member needs.",
    isPrivate: false,
    fields: [
      {
        label: "Shirt or top size",
        type: "single_choice",
        required: true,
        options: ["S", "M", "L", "XL", "XXL"],
      },
      { label: "Trouser or skirt size", type: "short_text" },
      { label: "Shoe size", type: "number" },
      {
        label: "What do you still need?",
        type: "multi_choice",
        options: ["Uniform", "Name tag", "ID card", "Phone line", "Keys", "Safety boots"],
      },
    ],
  },
  {
    key: "health",
    name: "Health and emergency",
    description:
      "Who to call in an emergency and anything the business should know to keep them safe at work.",
    isPrivate: true,
    fields: [
      mapped("emergency_name", { required: true }),
      mapped("emergency_phone", { required: true }),
      mapped("emergency_relationship"),
      {
        label: "Blood group",
        type: "single_choice",
        options: ["A+", "A−", "B+", "B−", "AB+", "AB−", "O+", "O−", "I don't know"],
      },
      {
        label: "Allergies or health conditions we should know about at work",
        type: "long_text",
        help: "Only if you're happy to share. Leave blank otherwise.",
      },
    ],
  },
];

export function starterForm(key: string): StarterForm | undefined {
  return STARTER_FORMS.find((f) => f.key === key);
}
