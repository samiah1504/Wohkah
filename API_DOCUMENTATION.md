# WOHKAH — API Documentation

WOHKAH has no public REST API yet. Its server interfaces are:

1. **Server Actions** used by the web app (`src/modules/*/server/actions.ts`).
2. **Route handlers** (`src/app/**/route.ts`).
3. **Database RPC functions** called through Supabase (PostgREST) with the user's own JWT.

Every one of them derives the user from the session and the workspace from the URL slug. None
accepts a company id or user id from the browser as a source of truth (ADR-0003).

## 1. Route handlers

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/auth/confirm` | GET | Public (link from email) | Completes email confirmation, password recovery and email change. Accepts `token_hash` + `type`, or `code` (PKCE). Redirects to a same-site `next` path only |
| `/w/[slug]/documents/contracts/[id]/download` | GET | RLS (anyone who can see the contract) | Redirects to a 60-second signed link to the signed PDF |
| `/w/[slug]/staff/export` | GET | `staff.export` | CSV of the staff list with the page's filters (`q`, `status`, `branch`). Job and contact fields only; cells quoted and formula-neutralised; `no-store` |
| `/apply/[token]` | GET (page) | Public, no account | A job opening's application page (only while open). Applications go through the `applyForJob` action |
| `/w/[slug]/attendance/export` | GET | `attendance.view` + plan feature `full_attendance` | CSV of attendance records between `from` and `to` (at most 93 days) for the staff the person may see; no coordinates; `no-store` |
| `/w/[slug]/salaries/export` | GET | `salaries.view` + `full_salaries` | CSV of a locked month, line by line; `no-store` |
| `/w/[slug]/salaries/payment-list` | GET | `salaries.manage` + `full_salaries` | CSV of names, bank details and amounts for paying from the business's own bank; `no-store` |
| `/w/[slug]/staff/[id]/documents/[docId]` | GET | RLS (private-details access for that staff member, or the staff member) | Redirects to a 60-second signed download link created with the viewer's own session; 404 otherwise |

## 2. Server Actions

All return a `FormState` (`{ status, message?, fieldErrors?, values? }`) or redirect. Workspace
actions read the `slug` field, resolve the workspace server-side, check the permission, validate
with zod and write with the user's Supabase client, so RLS applies.

| Module | Action | Permission | Notes |
|---|---|---|---|
| identity | `login` | — | Rate-limited by IP and email; generic error on failure; redirects to MFA step when enrolled |
| identity | `register` | — | Rate-limited by IP; same response whether or not the email exists |
| identity | `requestPasswordReset` | — | Rate-limited; always the same message |
| identity | `resetPassword` | signed in | Also used for "change password" |
| identity | `signOut` | signed in | |
| identity | `verifyMfaLogin`, `startMfaEnrollment`, `confirmMfaEnrollment`, `disableMfa` | signed in | TOTP; disabling requires an aal2 session |
| identity | `updateProfile` | signed in | Own profile only |
| workspace | `createCompany` | signed in, confirmed email | Calls `create_company`; 5 per user per day |
| workspace | `updateCompanyProfile` | `company.settings.manage` | |
| workspace | `saveBranch`, `setBranchArchived` | `branches.manage` | Plan limit `branches` |
| workspace | `addHoliday`, `deleteHoliday` | `holidays.manage` | |
| access | `inviteMember` | `members.invite` | Only grantable roles; emails via Resend or returns a copyable link |
| access | `revokeInvitation` | `members.invite` | |
| access | `acceptInvitation` | signed in | Calls `accept_invitation` |
| access | `setMemberStatus` | `members.manage` | Not on yourself; owners only by owners |
| access | `setMemberRoles` | `roles.assign` | Adds before removing; escalation blocked by the database |
| staff | `saveStaff` | `staff.manage` | Add or edit; phone stored in E.164; redirects to the profile |
| staff | `changeStaffStatus` | `staff.manage` | Allowed transitions only (database rules) |
| staff | `savePrivateDetails` | `staff.sensitive` | Upsert of `employee_private` |
| staff | `prepareDocumentUpload` | `staff.manage` + `staff.sensitive` | Returns a signed upload URL for `<company>/<employee>/<uuid>-<name>`; type and 10 MB size checked |
| staff | `saveDocument` | `staff.manage` + `staff.sensitive` | Reads the stored file's real size, then records it (storage allowance enforced by the database) |
| staff | `setDocumentArchived` | `staff.manage` + `staff.sensitive` | Archive or restore; files are never deleted |
| staff | `inviteToPortal` | `members.invite` (+ `staff.manage`, checked by the database) | Invitation to the staff record's email, with no roles; accepting links the sign-in to the record |
| staff | `selectActiveStaff`, `reactivateStaff` | `staff.manage` | Plan-limit selection and reactivation |
| documents | `saveTemplate`, `setTemplateArchived` | `contracts.manage` + plan feature `digital_contracts` | |
| documents | `createContract` | `contracts.manage` | From a template, a starter template or a signed contract (updated version); fills staff and business fields |
| documents | `saveDraft`, `sendContract`, `cancelContract`, `retrySignedCopy` | `contracts.manage` | Sending emails the staff member a link when they have a staff portal sign-in |
| documents | `requestSigningCode`, `signContract` | the staff member, or `contracts.sign` for the business side | Code emailed to the signed-in person; signature recorded by `src/lib/signing` |
| documents | `saveJobDescription`, `setJobDescriptionArchived`, `assignJobDescription` | `job_descriptions.manage` + plan feature `job_descriptions` | Saving changed text publishes a new version |
| documents | `acknowledgeJobDescription` | the staff member | Current version of their own job description |
| access | `saveRole`, `setRolePermissions`, `deleteRole` | `roles.manage` | Every plan; Owner is the only built-in role |
| staff-setup | `saveSetupTemplate`, `setSetupTemplateArchived`, `startSetup`, `addSetupItem`, `setSetupItemStatus`, `cancelSetup` | `staff.manage` + plan feature `advanced_onboarding` | |
| staff-setup | `completeMySetupItem`, `prepareSetupUpload`, `submitSetupDocument` | the staff member | Own items only; documents only when requested |
| forms | `saveForm`, `setFormArchived`, `assignForm`, `reviewForm`, `cancelAssignment` | `staff.manage` + `advanced_onboarding` | Approving linked private answers needs `staff.sensitive` |
| forms | `submitForm` | the staff member | Answers checked against the questions they were sent |
| recruitment | `saveOpening`, `setOpeningStatus`, `addApplicant`, `prepareManualCvUpload`, `moveApplicant`, `rateApplicant`, `addApplicantNote`, `deleteApplicant`, `scheduleInterview`, `cancelInterview` | `recruitment.manage` + plan feature `recruitment` | Deleting removes the CV too; hired applicants can't be deleted |
| recruitment | `recordFeedback` | a named interviewer (or `recruitment.manage`) | Checked by the database |
| recruitment | `hireApplicant` | `recruitment.manage` + `staff.manage` | Creates the staff record; redirects to it |
| attendance | `acceptLocationNotice`, `prepareClockPhoto`, `clockAttendance`, `takeBreak` | the staff member | Called from the clock screen with the phone's position; the database decides. Breaks need `full_attendance` |
| attendance | `recordManually` | `attendance.manage` | Not for one's own record; reason required |
| attendance | `saveAttendanceSettings` | `attendance.manage` | Grace minutes only on Starter and above |
| attendance | `saveStaffHours`, `clearStaffHours`, `saveShift`, `decideSwap`, `decideCorrection` | `attendance.manage` + `full_attendance` | Checked again by RLS and the functions |
| attendance | `requestSwap`, `answerSwap`, `cancelSwap`, `requestCorrection`, `cancelCorrection` | the staff member | Own shifts and records only |
| leave | `requestLeave`, `cancelLeave` | the staff member | Own leave only; managers with `leave.manage` may also cancel approved leave |
| leave | `recordLeave`, `decideLeave`, `adjustBalance`, `saveLeaveType`, `setLeaveTypeArchived` | `leave.manage` | Not for one's own leave; checked again by the functions and RLS |
| salaries | `setSalary`, `createRun`, `recalculateRun`, `deleteRun`, `recordPayment`, `voidPayment`, `addAdjustment`, `removeAdjustment`, `addAdvance`, `stopAdvance`, `saveSalaryItem`, `setSalaryItemArchived`, `saveSalarySettings` | `salaries.manage` | Plan features checked by the functions |
| salaries | `approveRun`, `returnRun` | `salaries.approve` | Second approval by a different person when required (Growth) |
| recruitment (public) | `prepareApplicationCv`, `applyForJob` | none (public link) | Rate-limited (`cv-upload:ip`, `apply:ip`, `apply:email`), consent and honeypot; calls `src/lib/applications` |

## 3. Database RPC functions (`public` schema)

| Function | Callable by | Security | Purpose |
|---|---|---|---|
| `create_company(p_name, p_slug, p_country_code?, p_timezone?, p_currency?, p_industry?, p_size_band?) → uuid` | authenticated | DEFINER | Company, owner membership, six system roles, Free subscription (one transaction) |
| `is_slug_available(p_slug) → boolean` | authenticated | DEFINER | Format, reserved words, uniqueness |
| `invitation_preview(p_token) → (company_name, company_slug, email, expires_at)` | anon, authenticated | DEFINER | Only for a valid, pending, unexpired token |
| `accept_invitation(p_token) → slug` | authenticated | DEFINER | Email must match the signed-in, confirmed user; single use |
| `workspace_context(p_slug) → jsonb` | authenticated | INVOKER (RLS) | Company, membership, roles, permissions, plan, features; `null` for non-members |
| `workspace_member_directory(p_company) → table` | authenticated | DEFINER | Members with emails; requires `members.view` |
| `rate_limit_hit(p_key, p_limit, p_window_seconds) → (allowed, remaining, reset_at)` | service role only | DEFINER | Fixed-window counter |
| `start_staff_setup`, `set_setup_item_status`, `complete_my_setup_item`, `submit_setup_document`, `cancel_staff_setup` | authenticated | DEFINER | New staff setup (checks permissions and ownership) |
| `assign_form`, `submit_form_response`, `review_form_response`, `cancel_form_assignment` | authenticated | DEFINER | Forms |
| `public_job_opening(p_token)`, `submit_application(...)` | service role only | DEFINER | Public job applications, via `src/lib/applications` |
| `schedule_interview`, `record_interview_feedback`, `cancel_interview`, `hire_applicant` | authenticated | DEFINER | Hiring |
| `accept_location_notice(p_company)` | authenticated | DEFINER | Records the current notice version for the caller's staff record |
| `clock_attendance(p_company, p_action, p_lat, p_lng, p_accuracy, p_request_id, p_photo_path?, p_user_agent?) → jsonb` | authenticated | DEFINER | Clock in or out: notice, plan, accuracy, haversine distance inside an approved work location of the caller's branch, one record per day, one open record, idempotent per request id |
| `attendance_break(p_company, p_action, p_lat, p_lng, p_accuracy, p_request_id) → jsonb` | authenticated | DEFINER | Start or end a break at an approved work location (Starter) |
| `record_attendance_manually(p_employee, p_date, p_in, p_out, p_note) → uuid` | authenticated | DEFINER | `attendance.manage` for that person, not oneself |
| `expected_days(p_company, p_from, p_to)` | authenticated | DEFINER | Expected working day per visible staff member (roster, holiday, own hours, business hours), up to 62 days |
| `swap_colleagues`, `request_shift_swap`, `answer_shift_swap`, `cancel_shift_swap`, `decide_shift_swap` | authenticated | DEFINER | Shift swaps; notifications to the colleague, managers and both staff |
| `request_attendance_correction`, `cancel_attendance_correction`, `decide_attendance_correction` | authenticated | DEFINER | Corrections; approval updates or creates the record and marks it corrected |
| `request_leave(p_company, p_type, p_start, p_end, p_half, p_reason) → uuid` | authenticated | DEFINER | The caller's own request: working days, balance (including pending), no overlaps, same year, up to 30 days back |
| `record_leave(p_employee, p_type, p_start, p_end, p_half, p_note) → uuid` | authenticated | DEFINER | `leave.manage` for that person, not oneself; approved straight away |
| `decide_leave(p_request, p_approve, p_note)`, `cancel_leave(p_request)` | authenticated | DEFINER | Approval rechecks the balance and takes the days; cancelling approved leave gives them back |
| `adjust_leave_balance(p_employee, p_type, p_year, p_days, p_note)` | authenticated | DEFINER | Whole or half days with a reason |
| `leave_balances(p_company, p_year)` | authenticated | DEFINER | Granted, carried, taken, adjusted, balance and pending per person and type the caller may see |
| `leave_calendar(p_company, p_from, p_to)` | authenticated | DEFINER | Who is off (≤ 92 days): `leave.view`, or approved leave in the caller's own branch (names and dates only) |
| `set_staff_salary(p_employee, p_from, p_lines, p_note) → uuid` | authenticated | DEFINER | Salary from a month: `[{item_id, amount_kobo}]`; not one's own |
| `staff_salaries_for(p_company, p_period)` | authenticated | DEFINER | Salary lines in force in a month, for people the caller may see |
| `create_salary_run(p_company, p_period, p_branch?)`, `recalculate_salary_run`, `delete_salary_run` | authenticated | DEFINER | Prepare a month (branch only on Growth; whole business or branches, not both) |
| `approve_salary_run(p_run) → text`, `return_salary_run(p_run)` | authenticated | DEFINER | Lock, or wait for a second approver; send back |
| `record_salary_payment(p_run, p_employee, p_paid_on, p_method, p_reference)`, `void_salary_payment(p_payment, p_reason)` | authenticated | DEFINER | Records of payments the business made |
| `salary_payment_list(p_run)` | authenticated | DEFINER | Names, bank details and amounts for a locked run (Starter, `salaries.manage`) |
| `add_salary_adjustment`, `remove_salary_adjustment`, `add_salary_advance`, `stop_salary_advance`, `salary_advances_for` | authenticated | DEFINER | Bonuses, one-off deductions and advances (Starter) |
| `app.close_stale_attendance() → int` | service role / `pg_cron` | DEFINER | Closes records open for 20 hours as "didn't clock out" |
| `app.send_due_reminders() → int` | service role / `pg_cron` | DEFINER | Writes due reminders into `notifications`, once each |

Errors raised for users use stable keys (`slug_taken`, `slug_reserved`, `invitation_invalid`,
`invitation_email_mismatch`, `email_not_confirmed`, `plan_limit_exceeded:<feature>:<limit>`) that
`src/lib/errors.ts` turns into messages.
