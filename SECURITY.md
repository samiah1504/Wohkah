# WOHKAH — Security Architecture

Status: **Proposed (Phase 0)**. Each phase adds verified controls to this document.

## 0. Implemented and tested in Phase 1

| Control | Where | Proven by |
|---|---|---|
| RLS on every table; anon reads only the pricing catalogue | migration 5 | `tests/db/rls-coverage.test.ts` (catalog checks cover future tables automatically) |
| Company A can't read or change Company B data in any tenant table | RLS + column grants | `tests/db/tenant-isolation.test.ts` (iterates every table with `company_id`), `tests/e2e/tenancy.spec.ts` |
| Cross-tenant references impossible | composite foreign keys | `tenant-isolation.test.ts` |
| Browser-supplied company ids ignored | `TenantContext` from URL slug + session; `company_id` not updatable | `tenant-isolation.test.ts`, e2e |
| Multi-company users act only in the selected workspace | per-workspace permissions, URL-scoped context | `tenant-isolation.test.ts` §5, e2e workspace switch |
| No privilege escalation (roles, permissions, Owner) | triggers + `app.can_grant_role` | `tests/db/access-control.test.ts` |
| At least one active owner; owners managed only by owners | deferred constraint triggers | `access-control.test.ts` |
| Plan limits enforced in the database | triggers + RLS (`admins`, `branches`, `custom_roles`) | `access-control.test.ts`, `tests/e2e/workspace.spec.ts` |
| Append-only audit log of administrative changes | generic audit trigger; UPDATE/DELETE blocked for every role | `tests/db/workspace-and-audit.test.ts` |
| Invitations: 256-bit tokens, stored hashed, single use, email-bound, 7-day expiry | `company_invitations`, `accept_invitation` | `workspace-and-audit.test.ts`, e2e |
| Platform admin access requires an aal2 (MFA) session | `app.is_platform_admin` | `workspace-and-audit.test.ts` |
| Rate limits (login, sign-up, reset, MFA, invitations, workspace creation); fail closed | `rate_limit_hit` + `src/lib/rate-limit` | `workspace-and-audit.test.ts` |
| No account enumeration on login, sign-up or reset | identity actions | `tests/e2e/auth.spec.ts` |
| Open-redirect protection on `next` | `safeNextPath` | unit tests |
| Service-role client restricted to allow-listed modules | ESLint `no-restricted-imports` | `pnpm lint` in CI |
| Session cookies never cached by CDNs | proxy sets `Cache-Control: private, no-store` | — |
| Baseline security headers (HSTS, no framing, nosniff, referrer, permissions) | `next.config.ts` | — |

**Not yet in place (planned):** nonce-based Content-Security-Policy and Sentry (before launch),
support-access approval flow (Phase 11),
data-subject request workflow (Phase 7), breach runbook (Phase 11).

### Subscriptions and payments (2026-11-13)

- Staff, work-location and branch allowances are enforced by database triggers; the UI
  only explains them. Plan-suspended staff fail `app.is_member()` (when that is their only role), so
  they lose workspace access without their records changing.
- Trial eligibility (one per workspace, one per owner every 12 months) is checked in `start_trial()`.
- Checkout prices come from `subscription_quote()` in the database, never from the browser.
- Paid entitlements change only in `apply_verified_payment()`, executable by `service_role` only and
  called after the transaction is verified with Paystack's API (webhook or callback). Amount and
  currency must match the invoice; repeat calls are idempotent. There is no simulated payment path in
  the app; tests use a clearly separated service-role fixture.
- Webhooks: HMAC-SHA512 over the raw body with `timingSafeEqual`, stored once per event id.
- `PAYSTACK_SECRET_KEY` is server-only (`src/lib/payments` is `server-only` and on the service-role
  allow-list). Live keys are refused unless `PAYSTACK_LIVE_APPROVED=true`.

### Staff records (Phase 2, 2026-11-14)

| Control | Where | Proven by |
|---|---|---|
| Private details and documents need `staff.sensitive`; viewing staff (`staff.view`) is not enough | RLS on `employee_private`, `employee_documents`, storage policies | `tests/db/staff-records.test.ts` |
| Branch-scoped roles see and manage only their branch's staff, private details and files | `app.has_permission_for` / `app.has_staff_permission` | `staff-records.test.ts` |
| Staff read their own record, private details, documents and history, and change nothing | `app.is_own_staff_record`; no write policy for self | `staff-records.test.ts`, `tests/e2e/staff.spec.ts` |
| Files stay inside their business and staff member's folder; private bucket; 60-second signed links issued with the viewer's own access | storage policies, path check on `employee_documents`, `/staff/[id]/documents/[docId]` | `staff-records.test.ts` (runs on Supabase in CI), e2e |
| Uploads go straight to storage with a signed upload URL; the server reads the stored size back before recording it, and the database enforces the plan's storage allowance | `prepareDocumentUpload`, `saveDocument`, `app.employee_documents_checks` | `staff-records.test.ts` |
| History is append-only and written only by the database | triggers; no client grants | `staff-records.test.ts` |
| No hard deletes of staff or documents | no DELETE grants; archive only | `staff-records.test.ts` |
| Status changes follow fixed rules; plan pauses only via the subscription flow | `app.staff_status_allowed`, `app.employees_guard` | `staff-records.test.ts`, unit tests |
| Staff portal invitations link to a record only for someone with `staff.manage`, a matching email and an unlinked record | `app.company_invitations_employee_guard` | `staff-records.test.ts`, e2e |
| The staff list download needs `staff.export`, contains no private details and neutralises spreadsheet formulas | `/staff/export`, `src/lib/csv.ts` | unit tests, e2e |

### Contracts and electronic signing (Phase 3 part, 2026-11-15)

| Control | Where | Proven by |
|---|---|---|
| What is signed can't change: the database fingerprints the text when it's sent and refuses later edits; a signature is accepted only for the current fingerprint | `send_contract`, `app.contracts_guard`, `record_contract_signature` | `tests/db/contracts.test.ts` |
| Browsers can't write signatures, events or codes; signatures go through a service-role-only function that re-checks the signer's right to sign for that side | grants, `record_contract_signature`, `src/lib/signing` (service-role allow-list) | `contracts.test.ts` |
| The signer proves control of their email address: 6-digit code, hashed, 10 minutes, 5 tries, a new code cancels the old, 5 codes per 15 minutes | `src/lib/signing`, `contract_signing_codes`, rate limit `signing-code:user` | e2e `contracts.spec.ts` (wrong code refused) |
| One person can't sign for both the business and the staff member | `record_contract_signature` | `contracts.test.ts` |
| Drafts are visible only to people preparing contracts; staff see only their own sent documents; branch-scoped preparers see their branch | `app.can_view_contract` | `contracts.test.ts` |
| Evidence is append-only: signatures, events, job description versions and confirmations | `app.block_mutation` triggers | `contracts.test.ts` |
| Signed copies are private PDFs with a signing certificate, opened through 60-second links | `contracts` bucket policy, `/documents/contracts/[id]/download` | `contracts.test.ts` (storage, in CI), e2e |
| Plan features enforced in the database | RLS and guards (`digital_contracts`, `job_descriptions`) | `contracts.test.ts`, e2e |

No marketing or in-app text claims these signatures are legally binding; that waits for review by a Nigerian lawyer (ADR-0007). Starter templates say they are not legal advice.

### New staff setup, forms and hiring (Phase 3, 2026-12-21)

| Control | Where | Proven by |
|---|---|---|
| Staff never change their own record: form answers are stored separately and copied in only when a manager approves; private targets need `staff.sensitive` | `review_form_response`, `form_responses` RLS | `tests/db/forms.test.ts` |
| Staff can upload a document only when a setup item asks for one | `app.has_open_document_request`, storage policy `staff_documents_insert_requested` | `tests/db/staff-setup.test.ts` |
| Hiring is a Growth plan feature and needs `recruitment.manage` (Owner by default, sensitive) | RLS, `app.company_has_feature(..,'recruitment')` | `tests/db/recruitment.test.ts` |
| Interviewers see only the applicants they interview, can't move them along, and see only their own feedback | `app.is_interviewer`, `app.can_see_applicant` | `recruitment.test.ts` |
| Hiring creates a staff record only through `hire_applicant`, which also needs `staff.manage` for the branch and respects staff limits | `hire_applicant`, stage trigger | `recruitment.test.ts` |
| CVs are in a private bucket (`applicant-cvs`, 5 MB, PDF/Word/JPG/PNG), under `{company}/{opening}/`, opened through 5-minute signed links | storage policies, `getApplicant` | `recruitment.test.ts` (storage, in CI), e2e `hiring.spec.ts` |
| Applicants' details can be deleted on request (row, history and CV); hired applicants stay linked to their staff record | `applicants_delete` policy, `deleteApplicant` | `recruitment.test.ts` |

**Public job applications (service-role allow-list entry `src/lib/applications/**`).** People applying
for a job have no account, so `public_job_opening` and `submit_application` are executable by the
service role only, and `src/lib/applications` is the only code that calls them. It can do exactly
three things: read the opening behind one 64-character random link (only while it is open, before its
closing date, and on a plan with hiring), create a one-time signed upload URL for one CV inside that
opening's folder, and record one application. `submit_application` re-checks the link, that the CV
path is inside the opening's folder and exists, and one application per email address per opening.
Server Actions in `src/modules/recruitment/server/apply.ts` rate-limit every call first
(`cv-upload:ip` 15/hour, `apply:ip` 10/hour, `apply:email` 5/day), require consent, and include a
honeypot field. Known limitation: a CV uploaded without the form being sent stays in storage
unreferenced; a cleanup job is planned with the reminders work.

### Attendance: clock in and out (Phase 4, 2026-12-24)

- **The database decides.** `clock_attendance` (SECURITY DEFINER) works out the staff member from the
  signed-in session, never from the browser, and checks: an active staff record, the `gps_clock_in`
  feature, the current location notice accepted, a position with an accuracy no worse than the
  business's threshold (default 100 m), and a haversine distance inside the radius of an approved work
  location the staff member may use (none of another branch's). Outside, the attempt is refused and
  nothing is stored. Staff can't clock in elsewhere (product owner decision, 2026-12-24); a manager with
  `attendance.manage` records the time by hand, with a reason, and the record is marked as recorded by
  hand. Managers can't record their own attendance.
- **Duplicates.** One open record per staff member and one record per work day (unique indexes); the
  phone sends a request id so a retried request is counted once; clock actions for a person are
  serialised with a row lock.
- **Spoofing (Phase 0 risk R-4).** GPS can be faked. The server flags readings rather than punishing:
  a weak reading, the exact same coordinates in and out, a shift over 16 hours, and records left open
  (closed hourly as "didn't clock out" after 20 hours). The product never claims the check is
  tamper-proof. An optional photo at clock-in and clock-out (per business, off by default) is kept in
  the private `attendance-photos` bucket, under `{company}/{staff}/`, readable only by the staff member
  and people with `attendance.view` for them, through 5-minute links.
- **Privacy.** Location is read only when the staff member taps Clock in or Clock out. The notice
  (`src/lib/copy/attendance.ts`, version 1) is shown before the first clock-in and its acceptance is
  stored per version (append-only). Stored per event: time, coordinates to 6 decimals, accuracy,
  distance, work location, browser name. Attendance tables have no client write grants; reads follow
  `app.can_see_attendance` (own record, or `attendance.view` for that person's branch). Events and
  notice acceptances are append-only. The DPIA is drafted in `docs/DPIA_ATTENDANCE_LOCATION.md` and
  needs counsel review before customers use attendance.
- **Schedules, swaps and corrections (Starter).** Rosters and working hours are written only by people
  with `attendance.manage` for that staff member, on a plan with `full_attendance` (RLS). Late, left
  early and overtime are worked out by a database trigger, never sent by the browser. Swaps need the
  colleague's agreement and then a manager with `attendance.manage` over both people; corrections
  are approved by a manager other than the staff member, and the record is marked corrected with an
  event. The roster is readable by everyone in the business; records, breaks and corrections follow
  `app.can_see_attendance`.

### Leave (Phase 5 part, 2026-12-27)

- Two new permissions: `leave.view` (see requests, balances and who is off, per branch) and
  `leave.manage` (sensitive: approve, decline, record, cancel, adjust balances, set leave types).
  Both are given to Owner only by default.
- Requests, approvals, cancellations and balance changes go through SECURITY DEFINER functions;
  `leave_requests` and `leave_ledger` have no client write grants. The staff member is worked out from
  the session (`app.my_employee`), never from the browser. Nobody approves, records or adjusts their
  own leave.
- Balances are a ledger (`leave_ledger`, append-only): grants, carry-over, days taken, reversals and
  adjustments (adjustments need a reason). The database works out working days (weekends, days off and
  public holidays aren't counted) and refuses requests beyond the balance, overlapping requests and
  requests that run into the next year. Approval checks the balance again.
- Reads: own requests and balance, or `leave.view` for the person's branch. Colleagues in the same
  branch see only names and dates of approved leave (`leave_calendar`), never the type or reason.

### Salaries (Phase 5 part, 2026-12-28)

- Permissions: `salaries.view` (see salaries, runs, payments and slips), `salaries.manage` (set
  salaries, prepare runs, bonuses, deductions, advances, record payments, the bank payment list) and
  `salaries.approve` (approve and lock). All sensitive; Owner only by default; checked per branch.
  Nobody sets or changes their own salary, bonuses or advances.
- Every calculation happens in the database (`app.calculate_salary_run`, SECURITY DEFINER) in integer
  kobo; the browser never sends a total. Each run stores a snapshot of every line with an explanation,
  and a trigger makes locked runs, their staff rows and lines immutable, even for the service role.
- Runs, lines, payments, adjustments and advances have no client write grants; only pay items and
  salary settings are written directly, under RLS.
- Staff read only their own lines in locked runs (Starter and above) and their own payments.
- The payment list (`salary_payment_list`) returns bank details from `employee_private` to people with
  `salaries.manage` for the run's scope, so they can pay from their own bank. WOHKAH never sends money;
  payments are records, and removing one keeps it with a reason.
- PAYE, pension and NHF are not calculated: they are business-entered amounts, labelled as such on
  slips. ADR-0004's rules engine needs professional-verified figures and sign-off before launch.

## 1. Threat model (top concerns)

| Threat | Control |
|---|---|
| Tenant A reads or modifies tenant B data | RLS on every table, composite FKs, workspace resolved on the server, isolation test suite in CI |
| Forged `company_id` / IDs in requests | Request-body `company_id` is ignored. RLS checks every row. IDOR tests in the integration suite |
| Over-privileged insiders (owner reads DMs, salaries) | Least-privilege permission keys, sensitive tables separated, conversation-member-only messaging |
| Service-role key misuse or exposure | Server-only module, import allow-list lint rule, never a `NEXT_PUBLIC_*` variable, each use audited, keys rotated |
| Platform staff overreach | Separate `platform_admins` table, MFA (aal2), time-limited support grants approved by the company, full audit |
| Account takeover | Supabase Auth, leaked-password protection, rate-limited login and reset, optional TOTP MFA (required for owners on paid plans if approved, always for platform admins) |
| Payment fraud / replayed webhooks | HMAC-SHA512 signature verification, event-ID deduplication, amount and currency re-verified against the provider API before state changes |
| Malicious uploads | MIME sniffing, extension allow-list, size limits, private buckets, signed URLs, no inline HTML/SVG rendering of user files |
| GPS spoofing | Server-side validation and anomaly flags. Records are flagged, never auto-punished |
| Domain takeover | DNS TXT ownership verification, unique active hostname, periodic re-verification, automatic deactivation on DNS drift |
| XSS / CSRF | React escaping, strict CSP with nonces, Server Actions' origin checks, `SameSite=Lax` httpOnly cookies |

## 2. Authentication

- Supabase Auth (email and password, invitation links, password reset, optional TOTP MFA).
- Session cookies via `@supabase/ssr`, refreshed in `proxy.ts`. Server code calls `auth.getUser()`, which
  validates with the Auth server, and never trusts an unverified session.
- Platform admin routes require `aal2`. A sensitive step-up (approving payroll, changing bank details)
  can require re-authentication or MFA.
- Custom domains: authentication goes through a one-time, short-lived handoff token issued by
  `app.wohkah.com` and exchanged for a session on the custom domain. Cookies are never set on a domain we
  don't control.

## 3. Authorisation layers

1. **Proxy:** session refresh and host-to-tenant rewrite only. *Not* an authorisation layer.
2. **Tenant resolution:** membership check, otherwise 404.
3. **Service layer:** `require(ctx, permission)` and `assertFeature(ctx, feature)` give clear errors.
4. **RLS:** the authoritative check on every row, independent of layers 1–3.
5. **Storage RLS:** object path prefix `company_id/` plus a permission check.
6. **Realtime RLS:** private channels authorised against conversation membership.

## 4. Tenant isolation test suite (required by the master prompt, Phase 1+)

These run in CI on every push (`tests/db`, Vitest + `pg`, executing as the `authenticated` role with
real JWT claims exactly as PostgREST does) and in the end-to-end suite (`tests/e2e`). Items 3 and 4
are covered by `tests/db/staff-records.test.ts` since Phase 2:

1. Company A user cannot SELECT any Company B row in any tenant table. The test iterates over **every
   table with a `company_id` column**, so new tables are covered automatically.
2. Company A user cannot INSERT, UPDATE or DELETE Company B rows, including by spoofing `company_id` in
   the payload.
3. Company A user cannot list, download or sign URLs for Company B storage objects.
4. An employee cannot read another employee's personal, bank, tax, compensation or document records
   without a scoped permission.
5. A user who belongs to A and B, working in workspace A, receives only A data from every service
   function.
6. Changing IDs in API and Server Action calls (company, employee, document, conversation) never bypasses
   access control.
7. A company owner cannot read a private conversation they are not a member of.
8. A new table without RLS fails CI (a catalog check over `pg_class.relrowsecurity`).

## 5. Data protection: Nigeria Data Protection Act 2023 / NDPC

Must be reviewed by qualified counsel before launch. The engineering commitments:

- **Roles:** the customer company is the *controller* of employee data and WOHKAH (Crift Concepts) is the
  *processor*. We provide a Data Processing Agreement.
- **Lawful basis:** customers record theirs (employment contract, legal obligation for payroll, legitimate
  interest for attendance). WOHKAH supplies notice templates.
- **Data minimisation:** gender is optional and collected only where required by law. Location is
  collected **only at attendance events**. There is no continuous or background tracking.
- **Location privacy notice:** shown before the first clock-in, its acknowledgement recorded, and the
  rules visible to the employee at any time.
- **Data subject rights:** self-service profile access and correction, export of own data, and a request
  workflow for correction or erasure (subject to statutory retention).
- **Retention:** configurable per data class. Defaults are proposed in the retention schedule (Phase 7)
  and legally reviewed. Payroll and contract records are retained for the statutory period. Attendance GPS
  coordinates can be minimised after a configurable period while keeping the validation outcome.
- **Cross-border transfer:** the hosting region and transfer safeguards are documented (Supabase has no
  Nigeria region).
- **Breach response:** an incident runbook (Phase 11) with NDPC notification within the statutory window
  and notification of affected customers.
- **DPIA** for staff location data: drafted 2026-12-24 (`docs/DPIA_ATTENDANCE_LOCATION.md`), awaiting
  counsel review before customers use attendance.

## 6. Secrets management

- `.env.example` contains names only. Real values never enter git (`.gitignore` covers `.env*` except
  the example).
- Browser-visible variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_APP_URL`. **Nothing else.**
- The service-role key, Paystack secret, jobs worker secret, Resend key and Vercel token are server-only
  and differ for each environment.
- The jobs worker route (`/api/jobs/worker`) accepts only requests carrying `JOBS_WORKER_SECRET`
  (compared in constant time). Supabase Cron reads the secret from Supabase Vault, never from a
  migration file.
- Rate limits (Postgres-backed) cover login, sign-up, password reset, invitation sends, OTP
  verification and public endpoints.
- Secret scanning runs in CI.

## 7. Operational security (Phase 11)

Database backups and PITR, restore drills, dependency scanning, an audit-log review dashboard, alerting
for unusual access patterns (bulk exports, repeated permission denials), and a key-rotation runbook.
