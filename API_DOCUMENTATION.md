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
| `app.send_due_reminders() → int` | service role / `pg_cron` | DEFINER | Writes due reminders into `notifications`, once each |

Errors raised for users use stable keys (`slug_taken`, `slug_reserved`, `invitation_invalid`,
`invitation_email_mismatch`, `email_not_confirmed`, `plan_limit_exceeded:<feature>:<limit>`) that
`src/lib/errors.ts` turns into messages.
