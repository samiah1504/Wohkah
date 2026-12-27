/** Customer-facing text for leave (Phase 5). */
export const LEAVE_COPY = {
  title: "Staff Leave Requests",
  description: "Review staff leave requests and manage leave balances.",
  myTitle: "Leave requests",
  balancesTitle: "Leave balances",
  typesTitle: "Leave types",
} as const;

export const LEAVE_STATUS: Record<
  string,
  { label: string; variant: "info" | "success" | "warning" | "neutral" }
> = {
  pending: { label: "Waiting for approval", variant: "info" },
  approved: { label: "Approved", variant: "success" },
  declined: { label: "Declined", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};

export function daysLabel(days: number) {
  return `${days % 1 === 0 ? days : days.toFixed(1)} day${days === 1 ? "" : "s"}`;
}
