/** Customer-facing text for salaries (Phase 5). WOHKAH records payments; it never sends money. */
export const SALARY_COPY = {
  recordsTitle: "Salary records",
  monthTitle: "Monthly salaries",
  paymentsTitle: "Salary payments",
  slipsTitle: "Salary slips",
  adjustmentsTitle: "Bonuses, deductions and advances",
  reportsTitle: "Salary reports",
  settingsTitle: "Salary settings",
  taxNote:
    "WOHKAH doesn't calculate PAYE, pension or NHF yet. Enter the amounts you already use for each staff member, and check them with your accountant.",
  paymentNote:
    "WOHKAH doesn't send money. Pay your staff from your own bank or in cash, then record the payment here.",
} as const;

export const RUN_STATUS: Record<
  string,
  { label: string; variant: "info" | "success" | "warning" | "neutral" }
> = {
  draft: { label: "Being prepared", variant: "info" },
  awaiting_second_approval: { label: "Waiting for second approval", variant: "warning" },
  locked: { label: "Approved and locked", variant: "success" },
};

export const PAYMENT_METHOD: Record<string, string> = {
  bank_transfer: "Bank transfer",
  cash: "Cash",
  other: "Other",
};

export const ADVANCE_STATUS: Record<
  string,
  { label: string; variant: "info" | "success" | "neutral" }
> = {
  active: { label: "Being repaid", variant: "info" },
  repaid: { label: "Repaid", variant: "success" },
  stopped: { label: "Stopped", variant: "neutral" },
};
