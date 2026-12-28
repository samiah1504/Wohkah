import { isFeature, limitMessage } from "@/lib/entitlements";

type DbError = { code?: string; message?: string } | null | undefined;

/**
 * Translate a database / PostgREST error into a message safe to show users.
 * Internal details (table names, SQL) are never shown; unknown errors are
 * logged by the caller and replaced with a generic message.
 */
export function userMessageFor(
  error: DbError,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!error) return fallback;
  const msg = error.message ?? "";

  const limit = /plan_limit_exceeded:([a-z_]+):(\d+)/.exec(msg);
  if (limit) {
    const [, feature, value] = limit;
    if (feature && isFeature(feature)) return limitMessage(feature, Number(value));
    return "Your plan's limit has been reached. Upgrade your plan to add more.";
  }

  const staffLimit = /staff_limit_exceeded:(\d+)/.exec(msg);
  if (staffLimit) {
    return `Your subscription covers ${staffLimit[1]} active staff, and they're all in use. Upgrade your plan or add extra staff places (paid plans) from Settings → Subscription, or mark someone who has left as Left.`;
  }
  const locationLimit = /work_location_limit_exceeded:(\d+)/.exec(msg);
  if (locationLimit) {
    return `Your subscription covers ${locationLimit[1]} work location${locationLimit[1] === "1" ? "" : "s"}. Add another for ₦1,000 a month from Settings → Subscription, or archive one you no longer use.`;
  }
  const tooMany = /too_many_selected:(\d+)/.exec(msg);
  if (tooMany)
    return `You can keep up to ${tooMany[1]} staff active on this plan. Unselect some and try again.`;
  const selection = /staff_selection_required:(\d+)/.exec(msg);
  if (selection) {
    return `That plan includes ${selection[1]} active staff. Choose which staff stay active first (on the Staff page), then try again. No records are deleted.`;
  }

  const storage = /storage_limit_exceeded:(\d+)/.exec(msg);
  if (storage) {
    const mb = Number(storage[1]);
    const size = mb >= 1024 ? `${Math.round(mb / 1024)} GB` : `${mb} MB`;
    return `This file would take you past your plan's ${size} of file storage. Upgrade your plan from Settings → Subscription to store more.`;
  }

  const answer = /form_answer_(required|invalid):(.+)/.exec(msg);
  if (answer) {
    return answer[1] === "required"
      ? `Please answer "${answer[2]}".`
      : `Check your answer to "${answer[2]}".`;
  }

  const away = /not_at_work_location:(\d+):(.+)/.exec(msg);
  if (away) {
    return `You're not at an approved work location. You're about ${Number(away[1]).toLocaleString("en-GB")} m from ${away[2]}. Move closer and try again, or ask your manager.`;
  }
  const blurry = /location_not_accurate:(\d+)/.exec(msg);
  if (blurry) {
    return `Your phone's location is only accurate to about ${blurry[1]} m right now. Turn on precise location or step outside, wait a moment and try again.`;
  }

  const short = /leave_not_enough:([\d.]+)/.exec(msg);
  if (short) {
    const left = Number(short[1]);
    return left > 0
      ? `You only have ${left} day${left === 1 ? "" : "s"} of this leave left this year (after requests waiting for approval). Choose fewer days or another type of leave.`
      : "You have no days of this leave left this year. Choose another type of leave, or talk to your manager.";
  }

  const known: Record<string, string> = {
    salary_not_found: "That salary record isn't available.",
    own_salary: "You can't set or change your own salary. Ask another person with salary access.",
    salary_lines_invalid: "Check the amounts: each must be more than ₦0.",
    salary_needs_earning: "Add at least one amount paid to the staff member, such as basic salary.",
    salary_period_invalid: "Choose a month no more than two months ahead.",
    salary_run_exists:
      "Salaries for that month are already being prepared. Open them from the month list.",
    salary_run_not_draft: "These salaries are approved, so they can't be recalculated.",
    salary_run_locked: "These salaries are approved and locked, so they can't be changed.",
    salary_run_empty:
      "Nobody in this list has a salary yet. Set salaries first, then prepare the month again.",
    salary_negative_net:
      "Someone's deductions are more than their pay. Check their salary, deductions and advances.",
    salary_second_approver: "A different person must give the second approval.",
    salary_run_not_waiting: "These salaries aren't waiting for a second approval.",
    salary_run_not_locked: "Approve the month's salaries before recording payments.",
    salary_payment_invalid: "Check the payment date and method.",
    salary_already_paid: "This salary is already recorded as paid.",
    salary_payment_voided: "That payment record was already removed.",
    salary_reason_required: "Say why you're removing this payment record.",
    salary_adjustment_invalid: "Enter a description and an amount more than ₦0.",
    salary_month_locked: "That month's salaries are already approved and locked.",
    salary_advance_invalid:
      "The monthly repayment must be more than ₦0 and no more than the advance.",
    salary_advance_not_active: "This advance is no longer being repaid.",
    leave_type_not_found: "That type of leave isn't available. Choose another.",
    leave_dates_invalid: "Check the dates: the last day can't be before the first.",
    leave_crosses_year:
      "Leave can't run into the next year. Ask for the days up to 31 December, then the rest separately.",
    leave_too_long:
      "That's more than four months. Ask for a shorter period, or talk to your manager.",
    leave_overlaps: "You already have leave asked for or approved on some of those days.",
    leave_no_working_days: "Those days aren't working days for you, so no leave is needed.",
    leave_too_far_back:
      "You can only ask for leave up to 30 days back. Ask your manager to record it.",
    leave_not_found: "That leave isn't available.",
    leave_already_decided: "This leave request has already been answered.",
    leave_already_started: "This leave has already started. Ask your manager to change it.",
    own_leave: "You can't approve or record your own leave. Ask another manager.",
    leave_adjustment_invalid: "Enter whole or half days, for example 2 or -1.5.",
    leave_note_required: "Say why you're changing the balance.",
    already_on_break: "You're already on a break.",
    not_on_break: "You're not on a break.",
    shift_not_found: "That shift no longer exists.",
    shift_not_yours: "You can only offer your own shifts.",
    shift_not_swappable: "Only upcoming working shifts can be swapped.",
    colleague_not_found: "Choose a colleague who uses the staff portal.",
    swap_already_requested: "There's already a swap request open for this shift.",
    swap_not_found: "That swap request isn't available.",
    swap_already_answered: "This swap request has already been answered.",
    swap_clash:
      "One of them already has a shift that day, so the swap can't go ahead. Change the roster first.",
    correction_pending:
      "You've already asked for a correction for that day. Wait for a manager to answer it.",
    correction_while_open:
      "You're still clocked in that day. Clock out first, then ask for a correction.",
    correction_not_found: "That correction request isn't available.",
    correction_decided: "This correction request has already been answered.",
    location_notice_required: "Please read and accept the location notice before you clock in.",
    location_missing:
      "We couldn't read your location. Allow location access for this site in your browser and try again.",
    no_work_location:
      "Your business hasn't set up an approved work location for you yet. Ask your manager.",
    already_clocked_in: "You're already clocked in.",
    already_clocked_out_today:
      "You've already clocked in and out today. If that's wrong, ask your manager to fix your record.",
    not_clocked_in: "You're not clocked in.",
    staff_not_active: "Your staff record isn't active, so you can't clock in. Ask your manager.",
    no_staff_record:
      "Your sign-in isn't linked to a staff record in this business yet. Ask your manager.",
    photo_required:
      "Your business asks for a photo when you clock in or out. Take one and try again.",
    own_attendance: "You can't record your own attendance. Ask another manager.",
    attendance_note_required: "Say why you're recording this by hand.",
    attendance_times_invalid:
      "Check the times: clock-out must be after clock-in, within 24 hours, and not in the future.",
    attendance_exists: "There's already an attendance record for this person on that day.",
    applicant_already_hired: "This applicant has already been hired.",
    applicant_closed:
      "This applicant is no longer in progress. Move them back to a stage before arranging an interview.",
    interviewer_not_found:
      "One of the interviewers isn't an active member of your business any more.",
    interview_cancelled: "This interview was cancelled.",
    "access to this applicant": "You don't have access to this applicant.",
    "Use Hire to hire": "Use the Hire button to hire an applicant.",
    applicants_one_per_email: "Someone with this email address has already applied for this job.",
    "feature_not_in_plan:leave_requests": "Leave isn't available on your plan.",
    "feature_not_in_plan:basic_salaries": "Salaries aren't available on your plan.",
    "feature_not_in_plan:full_salaries":
      "Bonuses, deductions and the payment list are on the Starter plan and above.",
    "feature_not_in_plan:salary_advances": "Salary advances are on the Starter plan and above.",
    "feature_not_in_plan:advanced_salaries": "Salaries by branch are on the Growth plan and above.",
    "feature_not_in_plan:full_attendance":
      "Work schedules, breaks and corrections are available on the Starter plan and above. Upgrade from Settings → Subscription.",
    "feature_not_in_plan:recruitment":
      "Hiring is available on the Growth plan and above. Upgrade from Settings → Subscription.",
    form_not_found: "That form isn't available any more.",
    form_empty: "Add at least one question to the form before sending it.",
    form_not_open: "This form isn't open for answers.",
    form_not_submitted:
      "This form is waiting for the staff member, so there's nothing to review yet.",
    form_needs_private_access:
      "These answers update private details. Ask someone who can see private staff details to approve them.",
    "access to this form": "You don't have access to this form.",
    "Choose between 1 and 200 staff": "Choose between 1 and 200 staff members.",
    "feature_not_in_plan:digital_contracts":
      "Contracts and signing are available on the Starter plan and above. Upgrade from Settings → Subscription.",
    "feature_not_in_plan:job_descriptions":
      "Job descriptions are available on the Starter plan and above. Upgrade from Settings → Subscription.",
    "feature_not_in_plan:advanced_onboarding":
      "New staff setup is available on the Starter plan and above. Upgrade from Settings → Subscription.",
    setup_already_open:
      "This staff member already has a setup in progress. Finish or cancel it before starting another.",
    setup_closed: "This setup is finished or cancelled, so it can't be changed.",
    setup_item_locked: "That can't be changed directly. Use the buttons on the checklist.",
    template_not_found: "That checklist isn't available any more. Choose another.",
    document_not_found: "We couldn't find that document. Please upload it again.",
    "access to this item": "You don't have access to this item.",
    "completed another way":
      "This item ticks itself when the matching step is finished (for example, when the contract is signed).",
    "waiting for a document": "This item isn't waiting for a document.",
    "Only the staff member can submit": "Only the staff member can upload this document.",
    contract_locked:
      "This document has already been sent, so it can't be changed. Cancel it and prepare a new one.",
    contract_has_blanks: "Fill in every blank (shown in yellow) before sending.",
    job_description_changed:
      "This job description has just been updated. Reload the page to read the new version.",
    "access to this contract": "You don't have access to this document.",
    "access to this job description": "You don't have access to this job description.",
    "Only a signed contract":
      "Only a signed contract for the same staff member can be changed this way.",
    reporting_cycle: "That would create a loop in who reports to whom. Choose a different person.",
    status_change_not_allowed: "That status change isn't possible from the current status.",
    staff_already_linked: "This staff member already has a sign-in for the staff portal.",
    staff_email_mismatch:
      "Add this staff member's email address to their record first; the invitation is sent there.",
    "access to this staff record": "You don't have access to this staff record.",
    "trial_not_eligible:owner_trial_used":
      "You've already used a free trial in the last 12 months. You can subscribe, or keep using the Free plan.",
    "trial_not_eligible:workspace_already_trialled":
      "This business has already had its free trial. You can subscribe at any time.",
    "trial_not_eligible:already_on_paid_plan": "This business is already on a paid plan or trial.",
    trial_plan_invalid: "Free trials are available for Starter, Growth and Business.",
    not_a_downgrade: "That plan isn't lower than your current one. Use Upgrade instead.",
    nothing_to_pay: "There's nothing to pay for with that selection.",
    extra_staff_not_available:
      "Extra staff places are available on paid plans. Upgrade to add more staff.",
    interval_not_available: "That plan isn't available for yearly billing.",
    "at least one active owner": "Your business must always have at least one active owner.",
    slug_taken: "That web address is already taken. Try another.",
    slug_reserved: "That web address is reserved. Try another.",
    too_many_companies:
      "You've created several business accounts today. Please try again tomorrow.",
    email_not_confirmed: "Please confirm your email address first.",
    invitation_invalid: "This invitation is no longer valid. Ask for a new one.",
    invitation_email_mismatch:
      "This invitation was sent to a different email address. Sign in with that address to accept it.",
    not_authenticated: "Please sign in again.",
  };
  for (const [key, text] of Object.entries(known)) {
    if (msg.includes(key)) return text;
  }

  // Messages raised deliberately by our triggers are written for end users.
  const friendlyTriggerMessages = [
    "at least one active owner",
    "roles whose permissions you hold",
    "permissions you hold yourself",
    "cannot change your own membership status",
    "Only an owner",
    "System roles cannot be deleted",
    "Owner role",
    "cannot be placed under itself",
    "staff selection or reactivation",
    "New staff can only be added",
  ];
  if (friendlyTriggerMessages.some((m) => msg.includes(m))) return msg;

  switch (error.code) {
    case "42501":
      return "You don't have permission to do that.";
    case "23505":
      return "Something with that name already exists.";
    case "23503":
      return "That refers to something that no longer exists. Refresh and try again.";
    case "23514":
      return "Some of the details aren't valid. Check them and try again.";
    default:
      return fallback;
  }
}
