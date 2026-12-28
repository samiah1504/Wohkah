# WOHKAH — Database Architecture

Status: **Phase 1 implemented** (sections 2–3). Later phases (section 4) are still a plan. Tables
are created **incrementally by phase** through migrations in `supabase/migrations/`. This document is
updated whenever a migration lands.

## Migrations (Phase 1)

| File | Contents |
|---|---|
| `20261110000100_foundation.sql` | `app` schema, enums, generic triggers (`updated_at`, immutable `company_id`, append-only) |
| `20261110000200_core_tables.sql` | All Phase 1 tables, indexes and composite foreign keys |
| `20261110000300_security_helpers.sql` | RLS helper functions and entitlement resolution |
| `20261110000400_reference_data.sql` | Permission catalogue, system role templates, features, the five plans and their entitlements |
| `20261110000500_rls_policies.sql` | RLS on every table, explicit table and column grants, all policies |
| `20261110000600_integrity_and_audit.sql` | Profile creation, escalation guards, owner rule, plan limits, department cycles, audit trigger |
| `20261110000700_rpc.sql` | `create_company`, invitations, `workspace_context`, `is_slug_available`, `rate_limit_hit` |
| `20261110000800_member_directory.sql` | `workspace_member_directory` (emails only for `members.view`) |

| `20261113000100_pricing_trials_allowances.sql` | Approved prices, allowances and add-ons; generated feature matrix; Scale withdrawn; `employees` (minimal staff records with `plan_suspended`), `work_locations`; `trial_grants`, `subscription_events`, `notifications`, `billing_invoices`, `payment_transactions`, `webhook_events`; trial, selection, downgrade, quote, checkout and verified-payment functions; optional hourly `pg_cron` sync |
| `20261114000100_business_language.sql` | Data only: plain-language permission descriptions, Owner role description, trial-ended notification text |
| `20261114000200_branches_and_departments.sql` | Branch allowances 1/2/5/10; departments removed from plans, limits and the subscription overview |
| `20261114000300_remove_departments.sql` | Departments removed entirely: Department Manager holders and invitations moved to Operations Manager; department-scoped roles removed; `departments` table, `departments.manage`, `member_roles.department_id`, `employees.department_id` and the `department` role scope dropped. Copies kept in the private `archive` schema |
| `20261114000400_business_defined_roles.sql` | Owner is the only built-in role; existing roles become the business's own; new businesses start with Owner only; roles on every plan (`custom_roles` feature removed); administrators counted by access; invitations without a role give basic access |
| `20261114000500_registration_details.sql` | `profiles.first_name` / `last_name`; `user_registrations` (acquisition source, terms acceptance with database timestamp and version, separate marketing consent; owner-readable only); sign-up trigger validates every value (E.164 phone) |
| `20261114000600_staff_records.sql` | Phase 2 staff records: `employees` gains first/last name, per-business `staff_number`, `employment_type`, start/end dates and `reports_to` (no loops); status rules (`app.staff_status_allowed`); `employee_private`, `employee_history` (append-only, written by triggers), `employee_documents` and the private `staff-documents` bucket; permissions `staff.sensitive` and `staff.export`; branch-scoped staff policies; `company_invitations.employee_id` links a portal sign-in to a staff record; storage used counts staff documents |
| `20261115000100_contracts_and_job_descriptions.sql` | Phase 3 (part): `contract_templates`, `contracts` (draft → awaiting signatures → completed / cancelled; content frozen and SHA-256-fingerprinted on sending), `contract_signatures`, `contract_events` (both append-only), `contract_signing_codes` (service role only), `job_descriptions`, `job_description_versions` (immutable), `job_description_acknowledgements`, `employees.job_description_id`; permissions `contracts.manage`, `contracts.sign`, `job_descriptions.manage`; private `contracts` bucket; RPCs `send_contract`, `cancel_contract`, `record_contract_view`, `assign_job_description`, `acknowledge_job_description`, and service-role-only `record_contract_signature`, `set_contract_final_document` |
| `20261115000200_salaries_permission.sql` | Permission `salaries.view` ("See and manage staff salaries and salary slips"), given to Owner. Controls the Salary Management section; used by salaries in Phase 5 |
| `20261221000100_new_staff_setup.sql` | Phase 3: `setup_templates`, `setup_template_items`, `staff_setups`, `staff_setup_items` (staff or manager items: tasks, documents to collect, contract, job description); RPCs `start_staff_setup`, `set_setup_item_status`, `complete_my_setup_item`, `submit_setup_document`, `cancel_staff_setup`; staff may upload a document only when an open item asks for one |
| `20261221000200_forms.sql` | Phase 3: `forms`, `form_fields` (linked fields from a fixed list of staff record targets), `form_assignments` (questions copied when sent), `form_responses`; RPCs `assign_form`, `submit_form_response`, `review_form_response` (copies linked answers into the record on approval), `cancel_form_assignment`; form items in setups |
| `20261221000300_recruitment.sql` | Phase 3: plan feature `recruitment` (Growth and up), permission `recruitment.manage`; `job_openings` (random public link), `applicants`, `applicant_events`, `interviews`, `interview_feedback`; private `applicant-cvs` bucket; service-role-only `public_job_opening`, `submit_application`; RPCs `schedule_interview`, `record_interview_feedback`, `cancel_interview`, `hire_applicant` |
| `20261221000400_reminders.sql` | `app.send_due_reminders()` (hourly with `pg_cron`): in-app reminders for setup items, forms, answers waiting for review, interviews and job openings, each once (dedupe keys) |
| `20261224000100_attendance.sql` | Phase 4: permissions `attendance.view`, `attendance.manage`; work location map point and radius editable; `attendance_settings`, `attendance_notice_acceptances`, `attendance_records`, `attendance_events`; `app.distance_m` (haversine); RPCs `accept_location_notice`, `clock_attendance`, `record_attendance_manually`; `app.close_stale_attendance()` hourly; private `attendance-photos` bucket; people with `attendance.view` can read staff names |
| `20261224000200_schedules.sql` | Phase 4 (Starter, feature `full_attendance`): `staff_work_hours`, `shifts`, `shift_swap_requests`, `attendance_breaks`, `attendance_corrections`; schedule columns on `attendance_records` filled by a trigger from `app.expected_day`; `app.attendance_position` shared by clock and break; RPCs `expected_days`, `attendance_break`, `swap_colleagues`, `request_shift_swap`, `answer_shift_swap`, `cancel_shift_swap`, `decide_shift_swap`, `request_attendance_correction`, `cancel_attendance_correction`, `decide_attendance_correction` |

Each file documents its rollback steps in its header. Production is forward-only.

**Differences from the Phase 0 design:**

- `member_roles` uses a real `branch_id` column (composite foreign key) instead of one polymorphic
  `scope_id`, so scoped roles get referential integrity. (A `department_id` column existed until
  2026-11-14.)
- RLS is enabled but not FORCED (see conventions below).
- Clients never write `company_id` on update and never read `company_invitations.token_hash`:
  enforced with column-level grants as well as policies.
- Added `role_templates`, `features` and `rate_limit_buckets`.

## 1. Conventions

| Concern | Rule |
|---|---|
| Primary keys | `id uuid primary key default gen_random_uuid()` |
| Tenancy | Every tenant-owned table has `company_id uuid not null references companies(id)`, plus `unique (company_id, id)` so composite foreign keys can target it. |
| Cross-tenant integrity | References between tenant tables use **composite FKs**: `foreign key (company_id, branch_id) references branches (company_id, id)`. The database therefore refuses to link Company A's work location to Company B's branch. |
| Timestamps | `created_at timestamptz not null default now()`, `updated_at` maintained by trigger. Every column is `timestamptz`. Business dates (pay period, leave day) are `date`, interpreted in the company's timezone. |
| Actors | `created_by uuid references auth.users(id)` where meaningful |
| Money | `amount_minor bigint not null` + `currency char(3) not null` (NGN = kobo). Never `float`/`numeric` for stored amounts. Rates are stored as `numeric(9,6)`. |
| Enums | Postgres `enum` for stable state machines (`employee_status`), lookup tables for configurable values (leave types, salary components). |
| Retention | `archived_at timestamptz` instead of deleting. Financial and legal tables (payroll, payslips, contracts, signatures, loans, audit) **block DELETE and post-lock UPDATE** through policy *and* trigger. |
| Indexes | Every FK and every `company_id` (leading column of composite indexes used by RLS). Partial unique indexes for business rules (one open attendance record per employee). |
| Naming | `snake_case`, plural tables, `<thing>_id` FKs, `idx_<table>_<cols>`, `<table>_<rule>_check`. |
| RLS | Enabled on **every** table in `public` (not FORCED: the API roles are always subject to RLS, while the migration owner, which owns the SECURITY DEFINER helpers, must bypass it to avoid policy recursion). No table is reachable by API roles without a policy. Privileges are also granted explicitly per table and column. |
| Functions | Security helpers live in a private `app` schema (not exposed through the API) as `security definer`, `stable` and `set search_path = ''`. |
| Migrations | One concern per file, forward-only in production. Each migration documents its rollback steps in a header comment. Generated TS types (`supabase gen types`) are committed. |

## 2. RLS helper functions (Phase 1)

```sql
-- private schema, not exposed through PostgREST
create schema if not exists app;

app.uid() returns uuid                         -- (select auth.uid()), wrapped so the planner caches it
app.is_member(p_company uuid) returns boolean  -- active membership of the current user
app.member_id(p_company uuid) returns uuid
app.has_permission(p_company uuid, p_key text) returns boolean
       -- true if any of the user's member_roles in p_company grants p_key (any scope)
app.has_permission_for(p_company uuid, p_key text, p_branch uuid) returns boolean
       -- scope-aware: company scope, or a matching branch scope
app.can_access_employee(p_company uuid, p_employee uuid, p_key text) returns boolean
       -- self, or a scoped permission over that employee's branch
app.company_has_feature(p_company uuid, p_feature text) returns boolean
app.is_platform_admin() returns boolean        -- platform_admins + aal2 in the JWT
```

Typical policy shapes:

```sql
-- membership-gated read
create policy branches_select on branches for select to authenticated
  using (app.is_member(company_id));

-- permission-gated write
create policy branches_insert on branches for insert to authenticated
  with check (app.has_permission(company_id, 'branches.manage'));

-- employee-private data: self or scoped permission
create policy bank_details_select on employee_bank_details for select to authenticated
  using (app.can_access_employee(company_id, employee_id, 'employees.bank.view'));
```

## 3. Phase 1 tables (detailed)

### Identity and tenancy

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `full_name`, `avatar_path`, `phone`, `locale`, `timezone` | Global person profile. Created by trigger on signup. A user reads and updates their own row. Co-members can read `full_name` and `avatar` through a view. |
| `companies` | `id`, `slug` (unique, citext), `name`, `legal_name`, `business_email`, `phone`, `industry`, `country_code`, `address jsonb`, `website`, `size_band`, `timezone`, `currency`, `working_days int[]`, `work_start time`, `work_end time`, `logo_path`, `status` (`active`, `suspended`, `closed`), `created_by` | Created only through an RPC `app.create_company()` that also seeds the owner member, roles and the Free subscription in one transaction. |
| `company_members` | `id`, `company_id`, `user_id`, `status` (`invited`, `active`, `suspended`, `removed`), `invited_by`, `joined_at` | `unique (company_id, user_id)`. A user ↔ company link, separate from the HR record. |
| `company_invitations` | `id`, `company_id`, `email`, `token_hash`, `role_ids uuid[]`, `expires_at`, `accepted_at` | Only a SHA-256 hash of the token is stored. |
| `branches` | `id`, `company_id`, `name`, `address jsonb`, `timezone`, `archived_at` | |
| `public_holidays` | `id`, `company_id`, `date`, `name`, `branch_id?` | Company calendar |

### Access control

| Table | Key columns | Notes |
|---|---|---|
| `permissions` | `key text pk`, `module`, `description`, `is_sensitive` | Global catalogue, seeded by migration. Read-only to clients. |
| `roles` | `id`, `company_id`, `name`, `system_key` (`owner`, or null for the business's own roles), `is_locked` | The Owner role can't be deleted or emptied. |
| `role_permissions` | `role_id`, `permission_key`, `company_id` | Composite FK to `roles (company_id, id)` |
| `member_roles` | `id`, `company_id`, `member_id`, `role_id`, `scope_type` (`company`, `branch`), `branch_id`, `created_by` | Check constraint: exactly the column matching `scope_type` is set. The Owner role is company-scope only. A deferred trigger ensures each company always has ≥1 active Owner. Client inserts and deletes must pass the escalation check (`app.can_grant_role`). |

### Platform

| Table | Notes |
|---|---|
| `platform_admins` | `user_id`, `role` (`super_admin`, `support`, `finance`), `created_by`. No client-side write policy. Managed only by migration or super admin RPC. |
| `support_access_grants` | `company_id`, `granted_to` (platform admin), `approved_by` (company owner), `reason`, `expires_at`, `revoked_at`. Time-limited and audited. |

### Audit

| Table | Notes |
|---|---|
| `audit_logs` | `id bigint identity`, `company_id?`, `actor_user_id`, `actor_type` (`user`, `platform_admin`, `system`, `job`), `action` (`employee.updated`), `entity_type`, `entity_id`, `changes jsonb` (before/after with sensitive fields redacted), `ip inet`, `user_agent`, `request_id`, `created_at`. **Append-only**: INSERT through `app.audit()` only, no UPDATE or DELETE for anyone, and readable by holders of `audit.view` in the same company. Partitioned by month once volume justifies it. |
| `login_events` | Sign-in, failure, MFA and password reset events (from an Auth hook and the app) |
| `access_events` | Sensitive reads: payslip downloads, salary views, document downloads, support access |

### Rate limiting

| Table | Notes |
|---|---|
| `rate_limit_buckets` | `key text` (for example `login:ip:<hash>` or `reset:email:<hash>`), `window_start timestamptz`, `count int`, primary key `(key, window_start)`. Written only through `app.rate_limit_hit(key, limit, window)`, which increments and checks atomically in one statement. Not reachable by clients. Old windows are deleted by Supabase Cron. IPs and emails are stored hashed. |

### Entitlements foundation

| Table | Notes |
|---|---|
| `subscription_plans` | `id`, `code` (`free`, `starter`, `growth`, `business`, `scale`), `name`, `monthly_price_minor`, `annual_price_minor`, `included_employees`, `extra_employee_price_minor` (100000 = ₦1,000), `currency`, `is_public`, `version` |
| `plan_features` | `plan_id`, `feature_key`, `enabled`, `limit_value int?` (for example `storage_mb = 500`, `work_locations = 1`, `admins = 1`) |
| `company_subscriptions` | `company_id`, `plan_id`, `billing_interval`, `status` (`trialing`, `active`, `past_due`, `grace`, `canceled`, `expired`), `current_period_start`, `current_period_end`, `trial_ends_at` |
| `company_feature_overrides` | Add-ons and negotiated limits |

Seed prices (minor units, NGN):

| Plan | Monthly | Annual | Included |
|---|---|---|---|
| free | 0 | — | 3 |
| starter | 500 000 | 5 000 000 | 10 |
| growth | 1 000 000 | 10 000 000 | 25 |
| business | 1 500 000 | 15 000 000 | 50 |
| scale (withdrawn, not public, not active) | — | — | — |

Extra active staff (paid plans only) and extra work locations: 100 000 a month or 1 200 000 a year
each. Since `20261113000100`, `subscription_plans` also holds `extra_staff_annual_price_minor`,
`allows_extra_staff`, `extra_work_location_price_minor`, `extra_work_location_annual_price_minor`,
`allows_extra_work_locations`, `trial_days`, `support_level` and `report_history_months`;
`company_subscriptions` holds `extra_staff`, `extra_work_locations`, `pending_plan_id`,
`pending_change_at` and `staff_selection_required`.

### Subscriptions, trials and billing records (2026-11-13)

| Table | Notes |
|---|---|
| `employees` | Minimal staff record (full profile arrives in Phase 2). `status` includes `plan_suspended`, distinct from ordinary `suspended`; `status_before_plan_suspension` restores it. Active = `active`, `on_leave`, `suspended` |
| `work_locations` | Approved places for clock-in; optional `branch_id`. Counted against the work-location allowance |
| `trial_grants` | One per company (unique); `owner_user_id` enforces one per owner every 12 months; `outcome` |
| `subscription_events` | Append-only history shown on the subscription page |
| `notifications` | In-app reminders; unique `(user_id, dedupe_key)` prevents duplicates |
| `billing_invoices` | WOHKAH-priced invoices with line items and a unique `reference`; `open`, `paid`, `void`, `failed` |
| `payment_transactions` | Verified provider payments, unique per provider reference |
| `webhook_events` | Raw verified webhooks, unique per `(provider, event_id)` |

### Staff records (Phase 2, 2026-11-14)

| Table | Notes |
|---|---|
| `employees` | Job and contact record. `staff_number` is assigned per business by a trigger (advisory lock) and can't be changed; `full_name` is built from `first_name` / `last_name`; `reports_to` is a composite foreign key, never the person themselves and never a loop (`app.employees_no_cycle`). Status changes follow `app.staff_status_allowed()`; leaving sets `end_date`, rejoining clears it. Never deleted (no DELETE grant) |
| `employee_private` | One row per staff member: date of birth, gender, home address (jsonb), emergency contact, next of kin, bank (name, 6–20 digit account number, account name), TIN, pension PIN, PFA. Read with `staff.sensitive` for that staff member's branch, or by the staff member; written with `staff.sensitive` only |
| `employee_history` | Append-only events (`added`, `status_changed`, `job_title_changed`, `branch_changed`, `manager_changed`, `employment_type_changed`, `details_updated`, `private_details_updated`, `document_added`, `document_archived`, `portal_linked`). Written only by security-definer triggers; private-detail changes are recorded without the values |
| `employee_documents` | Metadata for files in the private `staff-documents` bucket (`<company>/<employee>/<file>`, 10 MB, PDF/Word/images). Counted against the plan's `storage_mb`; archive and restore only, never deleted. Same visibility as private details |

`app.has_staff_permission(company, employee, key)` checks a permission at the scope of that staff
member's branch, so a branch manager sees and manages only their branch.

### Contracts and job descriptions (Phase 3 part, 2026-11-15)

| Table | Notes |
|---|---|
| `contract_templates` | The business's templates (`kind` contract or policy), text in WOHKAH's document format with `{{Field}}` placeholders. Starter templates are copied in from the app (`starter_key`). Archive only |
| `contracts` | One document for one staff member. Clients edit only `title`/`body` while `draft`; `send_contract()` freezes it and stores `content_hash = sha256(id \n title \n\n body)`; status changes only through functions. `kind = contract` needs staff + business signatures, `policy` the staff member's only. `amends_id` links an updated version to a signed one. Never deleted |
| `contract_signatures` | One per party: signer, typed name or drawn PNG, consent text and version, the content hash signed, IP, device, time the email code was confirmed. Written only by `record_contract_signature()` (service role), which re-checks who may sign; one person can't sign both sides. Append-only |
| `contract_events` | Append-only history: created, sent, viewed, code sent, signed, completed, cancelled, signed copy saved |
| `contract_signing_codes` | SHA-256 of `contract:user:code`, 10-minute expiry, 5 attempts. No client access |
| `job_descriptions` / `job_description_versions` | Versions numbered by trigger and immutable; each saved change is a new version |
| `job_description_acknowledgements` | One per staff member per version, through `acknowledge_job_description()` (own record, current version only). Append-only |

Who sees a contract: `contracts.manage` for that staff member's branch (drafts included), or once sent, people with `contracts.sign` and the staff member themselves. Creating templates, contracts and job descriptions needs the plan features `digital_contracts` / `job_descriptions` (Starter and above).

### New staff setup, forms and hiring (Phase 3, 2026-12-21)

| Table | Notes |
|---|---|
| `setup_templates` / `setup_template_items` | Checklists the business reuses; items have an owner (staff or manager), a kind, a due offset in days, and a form for form items |
| `staff_setups` / `staff_setup_items` | One open setup per staff member; item status pending → submitted → done or skipped; status columns change only through functions |
| `forms` / `form_fields` | Fields can be linked to a staff record target (`app.form_map_targets()`); one field per target |
| `form_assignments` | A form sent to one staff member, with its own copy of the questions (`fields`), status pending/submitted/approved/returned/cancelled |
| `form_responses` | Answers; readable by the staff member and reviewers (`app.can_review_form`; private forms need `staff.sensitive`) |
| `job_openings` | Draft/open/closed, closing date, 64-hex `public_token` for the application link |
| `applicants` | Stage new/screening/interview/offer/hired/rejected/withdrawn, rating, CV path under `{company}/{opening}/`, consent time for online applications, `employee_id` once hired. One per email per opening |
| `applicant_events` | History written by triggers and functions; people who manage hiring can add notes only |
| `interviews` / `interview_feedback` | Interviewers are member ids; they see that applicant and give one feedback each |

### Attendance (Phase 4, 2026-12-24)

| Table | Notes |
|---|---|
| `work_locations` | Now with `latitude`, `longitude` (both or neither) and `radius_m` |
| `attendance_settings` | One row per business: `require_photo`, `max_accuracy_m` (20–500, default 100), `late_grace_minutes` (0–120, default 10) |
| `attendance_notice_acceptances` | Staff member and notice version, append-only |
| `attendance_records` | One per staff member per work day (business's local date); at most one open; status open/closed/missed_clock_out; source clock/manual/correction; `flags`; expected start and end, late, left early, overtime and break minutes. No client writes |
| `attendance_events` | Each accepted clock, break, manual, correction or auto-close event, with coordinates, accuracy, distance and work location for clock and break events; `request_id` unique; append-only |
| `staff_work_hours` | A staff member's own working days and hours (otherwise the business's) |
| `shifts` | Roster: one per staff member per day (deferrable unique for swaps), times or a day off; everyone in the business can read the roster |
| `shift_swap_requests` | with_colleague → with_manager → approved/declined, or cancelled; one open request per shift |
| `attendance_breaks` | Start and end, at most one open per record |
| `attendance_corrections` | Staff-proposed times for a day, pending → approved/declined/cancelled; one pending per day |

Who sees attendance: the staff member, and people with `attendance.view` for their branch
(`app.can_see_attendance`). All writes to records go through functions.

### Leave (Phase 5 part, 2026-12-27)

| Table | Notes |
|---|---|
| `leave_types` | Per business: name, `days_per_year` (null = no yearly limit, no balance kept), `carry_over_max`, `paid`, archived. Annual (15, carry 5), Sick (12) and Casual (5) are created for every business |
| `leave_requests` | Staff member, type, first and last day (same year), half day, working `days`, reason, pending → approved/declined, or cancelled. No client writes |
| `leave_ledger` | Append-only balance rows: grant (once per person, type and year; a share for the months left when someone starts during the year), carry_over (up to the type's limit), taken, reversal, adjustment |

A balance is the sum of the ledger for a person, type and year. Grants (and carry-over, once the previous year has ended) are added when
balances are read, when someone asks for leave, and hourly by `app.refresh_leave_years` (pg_cron).
`app.expected_day(employee, date, true)` treats approved full-day leave as not expected, so attendance
doesn't count it as an absence.

### Salaries (Phase 5 part, 2026-12-28)

All money is `bigint` kobo.

| Table | Notes |
|---|---|
| `salary_items` | Pay items per business: name, kind earning/deduction, `statutory` (paye/pension/nhf marker for business-entered amounts), archived. Six are created for every business |
| `staff_salaries` / `staff_salary_lines` | A person's monthly salary from a month on (`effective_from`, first of month, unique per person); one amount per pay item |
| `salary_settings` | Pay day; Growth: two approvals, unpaid-leave deduction, deduction per late arrival |
| `salary_adjustments` | One-off bonus or deduction for a person and month; `run_id` set once a locked run includes it |
| `salary_advances` | Amount, monthly repayment, first month, status active/repaid/stopped; repaid = sum of advance lines in locked runs |
| `salary_runs` | A month for the whole business or one branch (Growth); draft → awaiting_second_approval → locked; totals |
| `salary_run_staff` / `salary_run_lines` | Snapshot per person and line (source salary/adjustment/advance/unpaid_leave/lateness, explanation). Immutable once the run is locked |
| `salary_payments` | One active record per person per locked run: amount (take-home), date, method, reference; voided with a reason, never deleted |

Rounding: a daily rate (monthly pay ÷ the person's working days that month) and each deduction made
from it are rounded to the nearest kobo once per line.

## 4. Later-phase inventory (designed when each phase starts)

| Phase | Tables |
|---|---|
| 2 Employees | **Built** (see "Staff records" above). Job titles are typed freely with suggestions instead of a `positions` table; personal, emergency, next-of-kin, bank and tax details share one restricted `employee_private` table. Salary amounts arrive with salaries in Phase 5 |
| 3 Recruitment / new staff setup | **Built** (see above, with plainer names). Originally planned: `job_vacancies`, `applicants`, `applicant_stages`, `interviews`, `interview_feedback`, `onboarding_templates`, `onboarding_template_items`, `onboarding_assignments`, `onboarding_tasks`, `form_definitions`, `form_responses`, `contract_templates`, `contract_template_versions`, `employment_contracts`, `contract_versions`, `contract_signatures` (signer, consent text and hash, document SHA-256, IP, UA, OTP verification, timestamp), `signature_events`, `job_descriptions`, `job_description_versions`, `job_description_acknowledgements`, `policy_acknowledgements` |
| 4 Attendance / shifts | **Built** (see "Attendance" above). Shift patterns are regular working hours per person; no separate patterns or assignments tables. Originally planned: `work_locations` (lat, lng, radius_m, operating hours), `work_location_assignments`, `attendance_records` (one per employee per work day), `attendance_events` (clock in/out and breaks with lat, lng, accuracy_m, distance_m, validation_outcome, flags, device info), `attendance_corrections`, `attendance_exceptions`, `shifts`, `shift_patterns`, `shift_assignments`, `shift_swap_requests` |
| 5 Payroll / leave | `salary_components`, `salary_structures`, `salary_structure_components`, `employee_salary_assignments`, `statutory_jurisdictions`, `statutory_rule_versions` (country, effective_from, effective_to, rules jsonb, checksum, approved_by), `payroll_periods`, `payroll_runs` (status, rule_version_id, inputs_snapshot, totals, idempotency_key), `payroll_items`, `payroll_item_lines`, `payroll_adjustments`, `payroll_payments`, `payslips`, `leave_types`, `leave_policies`, `leave_balances`, `leave_ledger` (accruals, usage, carryover as ledger entries), `leave_requests`, `leave_approvals` |
| 6 Collaboration | `projects`, `project_members`, `tasks`, `task_assignees`, `task_dependencies`, `task_checklist_items`, `task_comments`, `task_attachments`, `conversations` (type: `direct`, `group`, `channel`, `announcement`), `conversation_members`, `messages` (`client_msg_id` unique per sender), `message_attachments`, `message_reactions`, `message_read_receipts`, `meetings`, `meeting_attendees`, `meeting_agenda_items`, `meeting_minutes`, `meeting_action_items` (`task_id` link) |
| 7 Docs / performance / lifecycle | `document_folders`, `company_documents`, `document_versions`, `document_permissions`, `document_acknowledgements`, `performance_cycles`, `performance_goals`, `kpis`, `performance_reviews`, `self_assessments`, `performance_feedback`, `improvement_plans`, `employee_loans`, `loan_schedules`, `loan_repayments`, `assets`, `asset_categories`, `asset_assignments`, `asset_returns`, `asset_maintenance`, `training_programmes`, `training_materials`, `training_assignments`, `training_completions`, `certificates`, `recognitions`, `offboarding_cases`, `offboarding_checklist_items`, `exit_interviews` |
| 8 Reports | `report_exports` (job status, file path, filters, expires_at). Reports read through permission-checked SQL views/functions. |
| 9 Billing / domains | `subscription_items`, `subscription_invoices`, `invoice_lines`, `payment_transactions`, `payment_methods` (provider token references only, **never card data**), `webhook_events` (`provider`, `event_id` unique, payload, processed_at), `usage_records` (daily active-employee counts), `company_domains` (hostname unique where active), `domain_verifications`, `company_branding` |
| 3 (first use) Background jobs | `outbox_events`, `jobs` (user-visible status and progress), `job_dead_letters`, plus `pgmq` queues and `pg_cron` schedules (ADR-0005) |
| 10 Notifications / automation | `notifications`, `notification_preferences`, `notification_templates`, `notification_deliveries` (channel, status, attempts, idempotency key) |
| 11 Platform | `platform_announcements`, `support_tickets`, `support_messages`, `system_settings`, `supported_countries` |

**Excluded:** no expense or expense-claim tables (Rule 10).

## 5. Integrity rules worth calling out

- **One open attendance session per employee:** partial unique index on `attendance_records (employee_id)
  where clock_out_at is null`.
- **Locked payroll is immutable:** a trigger raises an error on UPDATE/DELETE of `payroll_items` or lines
  when the run status is `locked` or `paid`.
- **Payment ≠ approval:** `payroll_payments` is a separate table, written only by holders of `payroll.pay`
  or by the verified webhook/job path.
- **Unique active domain:** `unique (hostname) where status in ('pending','verified','active')`.
- **Webhook idempotency:** `unique (provider, event_id)` on `webhook_events`.
- **Messages deduplicated:** `unique (conversation_id, sender_user_id, client_msg_id)`.
- **Leave balance consistency:** balances are derived from `leave_ledger`. An approval writes the ledger
  entry and the request state change in one transaction.
- **Billable employees:** `employees.status = 'active'` is the only billable state. A daily job writes
  the count to `usage_records`.
