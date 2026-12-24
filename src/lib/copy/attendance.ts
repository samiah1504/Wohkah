/**
 * Customer-facing text for attendance (Phase 4). Keep the location notice in
 * step with the database: bump `app.attendance_notice_version()` and
 * NOTICE_VERSION together whenever its meaning changes, so staff accept it again.
 */
export const NOTICE_VERSION = 1;

export const ATTENDANCE_COPY = {
  title: "Attendance",
  clockTitle: "Clock in and out",
  historyTitle: "My attendance history",
  todayTitle: "Who's at work today",
  reassurance: "Your location is only checked when you clock in or out.",
  manualBadge: "Recorded by hand",
  schedulesTitle: "Work schedules",
  shiftsTitle: "My shifts",
  correctionsTitle: "Attendance corrections",
} as const;

/** The location notice shown before the first clock-in. */
export const LOCATION_NOTICE = {
  title: "Before you clock in: how your location is used",
  points: [
    "When you tap Clock in or Clock out, your phone shares where you are at that moment, and how accurate that reading is.",
    "WOHKAH checks that you're at one of your business's approved work locations. If you're not, you can't clock in and nothing is saved.",
    "Your location is only checked when you clock in or out. WOHKAH does not follow you or check your location at any other time.",
    "What's saved: the time, the work location, how far you were from it and how accurate the reading was. Your manager and people your business allows can see this.",
    "If your business has switched it on, a photo is taken when you clock in or out so your manager can confirm it's you.",
    "If you can't clock in (for example, your phone is broken), your manager can record your time by hand.",
  ],
  accept: "I understand, continue",
} as const;

export const RECORD_STATUS: Record<
  string,
  { label: string; variant: "success" | "info" | "warning" | "neutral" }
> = {
  open: { label: "At work", variant: "info" },
  closed: { label: "Clocked out", variant: "success" },
  missed_clock_out: { label: "Didn't clock out", variant: "warning" },
};

/** Checks worth a manager's look. They are flags, not penalties. */
export const FLAG_LABELS: Record<string, string> = {
  low_accuracy: "Weak location reading",
  same_position: "Exact same spot in and out",
  long_shift: "Over 16 hours",
  missed_clock_out: "Didn't clock out",
  late: "Late",
  left_early: "Left early",
  unscheduled: "Not scheduled to work",
  corrected: "Corrected",
};

export const SWAP_STATUS: Record<
  string,
  { label: string; variant: "info" | "success" | "warning" | "neutral" }
> = {
  with_colleague: { label: "Waiting for your colleague", variant: "info" },
  with_manager: { label: "Waiting for a manager", variant: "info" },
  approved: { label: "Approved", variant: "success" },
  declined: { label: "Declined", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};

export const CORRECTION_STATUS: Record<
  string,
  { label: string; variant: "info" | "success" | "warning" | "neutral" }
> = {
  pending: { label: "Waiting for a manager", variant: "info" },
  approved: { label: "Approved", variant: "success" },
  declined: { label: "Declined", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const FLAG_HINT =
  "Flags point out things worth a look. They don't mean anything is wrong, and location checks can't rule out every trick, so talk to the person before acting.";

export function durationLabel(ms: number) {
  const mins = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
