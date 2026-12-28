# Changelog

All notable changes to WOHKAH are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Salaries (Phase 5 part, 2026-12-28)

#### Added
- Every plan: pay items (basic salary, housing and transport allowances, and PAYE, pension and NHF
  as amounts the business enters), each staff member's monthly salary from a chosen month, the
  monthly salary bill, preparing and approving a month's salaries (locked once approved), and
  recording each payment the business makes (date, method, reference). Staff see their payments.
- Starter plan and above: one-off bonuses and deductions, salary advances repaid from salary each
  month, salary slips in the staff portal (print or save as PDF), salary reports by month, and
  downloads of the month's salaries and a payment list with bank details for the business's own bank.
- Growth plan and above: salaries prepared branch by branch, deductions for approved unpaid leave and
  for late arrivals (optional), comparing take-home pay between two months, and an optional second
  approver.
- Separate access for preparing salaries and approving them; Owner has both by default.

#### Changed
- Salaries are now available on the pricing page, with plan labels that describe what each plan
  includes. "Loans" was removed from the salaries feature description (salary advances are built).
- Settings: Salaries tab for pay items and salary settings.

#### Not included yet
- WOHKAH doesn't calculate PAYE, pension or NHF. That needs figures confirmed by a payroll
  professional (ADR-0004).

### Leave (Phase 5 part, 2026-12-27)

#### Added
- Every plan: staff ask for leave from the staff portal (full or half days) and see their balance,
  their requests and colleagues who are off. Only working days are counted.
- Managers with leave access approve or decline requests, seeing who else is off at the same time
  and how many days the person has left; record leave agreed already (approved straight away); cancel
  approved leave; and change a balance with a reason.
- Leave balances for everyone, by year. Each business starts with Annual (15 days, up to 5 carried
  over), Sick (12) and Casual (5) leave, and can rename them, change the days, add its own types or
  archive them in Settings → Leave. The year's days are given on 1 January, with a share for people
  who start during the year.
- Approved leave isn't counted as an absence in attendance, and shows as "On leave".
- In-app notifications for requests, answers, recorded and cancelled leave.

#### Changed
- Leave requests are now available on the pricing page and in the feature lists.
- Removed a duplicate "Attendance settings" entry from the settings menu.

### Attendance reports and going live (Phase 4, 2026-12-24)

#### Added
- Growth plan and above: attendance reports for any dates (up to 62 days) and branch, with days
  worked, absences, hours, late arrivals, leaving early and overtime for each person, and late
  arrivals by week.
- Attendance and work schedules are now available in the menus, the pricing page and the feature
  lists.

#### Documentation
- Data protection impact assessment draft for staff location (awaiting counsel review) and the
  real-device test checklist.

### Attendance: work schedules, breaks and corrections (Phase 4, 2026-12-24)

#### Added
- Starter plan and above: regular working hours for each staff member (or the business's hours),
  and a weekly roster where a shift or day off replaces someone's regular hours for that day.
- Shift swaps: a staff member offers a shift to a colleague, the colleague agrees, then a manager
  approves and the roster updates.
- Breaks, started and ended at an approved work location; break time is taken off time worked.
- Late arrivals, leaving early and overtime worked out from the schedule, with a grace period set in
  Settings → Attendance. Who's at work today shows who is expected but not in yet, or absent.
- Correction requests: staff who forgot to clock in or out ask for the right times; a manager
  approves and the record is marked as corrected.
- Attendance download (CSV) for up to three months.

### Attendance: clock in and out (Phase 4, 2026-12-24)

#### Added
- Approved work locations now have a map point and a distance allowed, set by standing at the place
  and using the phone's location, or by typing the point.
- Staff clock in and out from the staff portal on their phone. They can only clock in at an approved
  work location: anywhere else they're told how far away they are. Before the first clock-in they
  read and accept a notice on how their location is used. Their location is only checked when they
  clock in or out.
- Optional photo at clock-in and clock-out, switched on per business in Settings → Attendance, with
  the location accuracy needed.
- Who's at work today, for any day, with flags worth a look; each person's attendance by month with
  a summary; and attendance recorded by hand by a manager, with a reason, for anyone who couldn't
  clock in.
- Records left open for 20 hours are closed as "didn't clock out".

### Reminders (Phase 3, 2026-12-21)

#### Added
- Hourly in-app reminders: new staff setup items and forms due tomorrow or overdue, answers waiting
  for review for two days, interviews tomorrow, and job openings closing tomorrow. Each reminder is
  sent once. Email reminders follow once email is set up.

### Hiring (Phase 3, 2026-12-21)

#### Added
- Hiring (Growth plan and above), under People → Hiring: job openings with type of work, branch,
  location, pay, closing date and description. Drafts, open and closed.
- Each open job has a private application link to share. People apply on their phone without an
  account, with an optional CV (PDF, Word or photo, up to 5 MB) and a short message, and must agree
  to the business keeping their application. One application per email address per job.
- Managers can also add applicants by hand, with a CV.
- Applicant stages (New, Shortlisted, Interview, Offer made, Not selected, Withdrew), a 5-star
  rating, notes and a full history. New applications notify people who manage hiring.
- Interviews with date, time, place and interviewers. Interviewers are notified, see only the people
  they interview, and record a recommendation, score and notes.
- Hire: adds the applicant to staff with their contact details and job title, then offers new staff
  setup and an invitation to the staff portal.
- Delete an applicant with their CV and history when they ask.
- New permission "Manage hiring" (Owner by default).

#### Fixed
- Form answers didn't show on the review page (server error) because the answers came back as a list.

### Forms (Phase 3, 2026-12-21)

#### Added
- Forms (Starter plan and above): build forms with short and long answers, numbers, dates,
  choices, yes or no, phone numbers and email addresses. Four starter forms: Staff details,
  Guarantor details, Uniform and equipment, Health and emergency.
- Questions can be linked to the staff record (phone number, date of birth, address, emergency
  contact, next of kin, bank, tax and pension details). Staff never change their record directly:
  linked answers are saved only when a manager approves them, and saving private details needs
  access to private staff details.
- Send a form to one or many staff from People → Forms or a staff record's Forms tab. Staff fill it
  in from the staff portal. A manager approves the answers or sends them back with a note.
- Forms marked private (and every form that saves private details) can only be read by the staff
  member and people who can see private staff details.
- A form can be a step in a new staff setup checklist; the step moves along as the form is
  answered and approved.
- Migration `20261221000200_forms.sql`. Answers are checked by the database against the questions
  as they were sent.

### New staff setup (Phase 3, 2026-12-21)

#### Added
- New staff setup (Starter plan and above): reusable checklists with starter checklists (Standard,
  Shop and sales staff, Driver). Items are tasks for the staff member or the manager, documents
  the staff member must upload, the employment contract, and the job description. Due dates
  count from the first day.
- Start a setup from People → New staff setup or from a staff record's Setup tab. Each person
  gets their own copy of the checklist, which managers can add to.
- Staff see a "Getting started" tab in the staff portal. They tick their own tasks and upload the
  documents they were asked for (only while a request is open). A manager accepts each document or
  sends it back with a note.
- Contract and job description items tick themselves when the contract is signed or the job
  description is confirmed. The setup completes itself when every required item is done or not
  needed. Starting, completing and cancelling a setup are recorded in the staff member's history.
- Migration `20261221000100_new_staff_setup.sql`: setup checklists, setups and items, guarded
  functions for each change of status, and row security for managers by branch and for the staff
  member's own record.

### Homepage hero refresh (2026-11-24)

#### Changed
- The hero has an art-directed background in the brand colours: walnut and espresso gradients,
  golden light, flowing shapes and fine grain.
- Two-weight headline (ivory, then golden emphasis) with a smaller, lighter supporting line.
- A phone showing WOHKAH, built in code with sample data that is labelled as such; modules not yet
  live show "Soon".
- More room on phones: 24px side padding, a narrower text column and larger gaps. On phones the
  phone sits between the words and the button.
- The hero ends at "Create your free account". The second button, the extra paragraph and the
  ticks below the button were removed.
- Phones (under 768px) follow the owner's reference: the label across the top, the headline and
  paragraph on the left, the full phone beside them on the right, then the button. A golden curve
  lights the phone from behind. Tested at 360, 375, 390 and 430px. Tablet and desktop layouts are
  unchanged.
- Hero art direction: a solid walnut background (#2B1D18) with sculptural metallic-gold ribbons
  drawn in SVG (#D69E00, #FFC629, #FFD978 with deep-amber folds, lit edges, light trails, glints
  and cast shadows) sweeping behind the phone and along the bottom and right. The top-right
  corner stays dark. Separate compositions for phones and for tablets and desktops. Text is pure
  white with #FFC629 gold emphasis.
- The site header is transparent with light text over the hero on the homepage until you scroll.
  Its side padding on phones is now 24px, to line up with the hero.

### Dashboard and navigation redesign (2026-11-15)

#### Changed
- New navigation in six sections: Home, People, Salary Management, Settings, Work and More, built
  from each person's access (`src/lib/navigation`). Staff with no management access get Home,
  My Work, My Attendance, My Salary and More.
- Desktop and tablet: a sidebar that collapses to icons (remembered), with each section's pages
  nested under it, the business switcher, a notification centre and the account menu.
- Phones: a five-item bottom bar (safe-area aware); Settings sits in More and the account menu.
- Section overview pages for People, Salary Management, Work, More and My Attendance; Settings has
  an overview grouped into Company, Team, Workplace and Account (Team Access and Roles appear under
  Team; their addresses haven't changed). Pages not built yet show "Coming soon" and are not links.
- Home: a greeting with the business and your role; staff numbers by status; "Needs your attention"
  (documents to sign, unconfirmed job descriptions, drafts, invitations); recent staff activity;
  quick actions; public holidays. Only real numbers are shown. Staff see what's waiting for them.
- The setup checklist moved to its own Setup guide (six steps checked against real records). Home
  shows a one-line progress bar until setup is done, and the guide stays in Settings.
- Notifications moved from a Home card to the bell in the header.

#### Added
- Permission "See and manage staff salaries" (`salaries.view`, migration
  `20261115000200_salaries_permission.sql`), given to Owner, so managers don't see Salary
  Management unless the owner allows it.

### Phase 3 (part): contracts, signing and job descriptions (2026-11-15)

#### Added
- **Documents** area (Contracts, Job descriptions, Templates) for people with the new access
  "prepare contracts", "sign for the business" or "write job descriptions" (all given to Owner).
- Template editor with formatting toolbar, live preview and fields filled from the staff record
  ({{Staff name}}, {{Job title}}, {{Start date}}…) or completed per contract ({{Monthly salary}}…).
  Four starter templates: contract of employment, confidentiality agreement, staff handbook
  acknowledgement and workplace rules acknowledgement, marked as not legal advice.
- Contracts: prepare for a staff member, fill in the blanks, send. The text is locked and
  fingerprinted. The staff member and someone signing for the business sign online (typed or drawn
  signature, consent, 6-digit email code). A signed PDF with a signing certificate is stored
  privately and can be downloaded. Cancel, and prepare an updated version of a signed contract.
- Policies to acknowledge: the staff member confirms they have read them.
- Job descriptions with versions. Assign them to staff, who confirm in the staff portal (again after
  each change). Managers see who has confirmed.
- Staff portal: "Waiting for you", plus Job description and Contracts tabs in My record. Staff
  records gain the same tabs for managers.
- Migration `20261115000100_contracts_and_job_descriptions.sql`; `pdf-lib` and `@pdf-lib/fontkit`
  (exact versions); Inter font files (SIL Open Font License) in `assets/fonts`.
- `EMAIL_DEV_INBOX_URL`: emails go to the local Mailpit inbox in development and CI.

#### Changed
- Contracts and job descriptions are shown as available on Starter and above.
- Test fix: a trial reminder test no longer fails late in the evening (Lagos time).

### Phase 2: staff records (2026-11-14)

#### Added
- Staff list with search (name, job title, email address, phone, staff number), Current / Left /
  Archived / All filters, a branch filter, 25 per page and a CSV download (`staff.export`).
- Add and edit staff on their own pages: first and last name, email address, phone (E.164), job title
  with suggestions, employment type, branch, who they report to and start date. Staff numbers are
  assigned automatically.
- Staff profile with Overview, Private details, Documents and History tabs; status changes (on leave,
  suspended, resigned, let go, rejoined, archived) following fixed rules.
- Private details: date of birth, gender, home address, emergency contact, next of kin, bank details,
  TIN, pension PIN and PFA, visible only with the new "private staff details" access.
- Private documents (PDF, Word, photos; 10 MB each) counted against the plan's storage; archive and
  restore, never deleted.
- Invite a staff member to the staff portal from their record; once they accept, they see their own
  record (read only) under **My record**.
- Migration `20261114000600_staff_records.sql`; permissions `staff.sensitive` and `staff.export`
  (given to Owner).

#### Changed
- "Add staff" opens a full page instead of a small dialog.
- Staff records are marked as available in the feature list and plan comparison.

### Registration page redesign (2026-11-14)

#### Changed
- `/register` has a plain, focused layout (logo, heading, form) and the copy "Create your account /
  Start your 7-day free trial and experience a better way to manage your business and your people."
- Fields: first name, last name, email, phone (country picker with flags, Nigeria +234 by default,
  validated with libphonenumber-js and stored in E.164), password with show/hide and live
  requirements, optional "How did you hear about WOHKAH?" (with "Other" detail).
- Required, unticked Terms of Use / Privacy Policy checkbox; separate optional marketing consent.
- Button "Start my free trial". After confirming their email, new owners start business setup with
  the 7-day trial of the recommended plan selected (Free is still one tap away; trial rules
  unchanged). Pricing "Start free" keeps Free selected.
- Login page unchanged.

#### Added
- `user_registrations` table and `profiles.first_name` / `last_name` (migration
  `20261114000500_registration_details.sql`); timestamps come from the database clock.

### Copy written as if every feature is live (2026-11-14)

#### Changed
- All hand-written "coming soon", "will", "not yet" and "on the way" sentences on the website and
  in the app are rewritten in the present tense (FAQs, homepage intro, About, Privacy, staff portal
  welcome, Staff and Work locations empty states).
- What isn't built yet is shown only by automatic "Coming soon" labels driven by the switches in
  `src/lib/copy/features.ts` and `FEATURE_INFO`; turning a switch on removes every label for that
  feature. Launch steps added to DEVELOPMENT_ROADMAP.md and the language guide.

### Homepage messaging rewrite (2026-11-14)

#### Changed
- New positioning: small and growing businesses with 1–50 staff (product owner). Removed "5 to 50
  staff", "no HR department" and "If you have people to manage" from the homepage, FAQs and
  metadata; language guide, AGENTS.md and README updated.
- Hero: "Running a business is already hard. Managing your staff shouldn't make it harder.", with
  "Create your free account" and "See how it works".
- Problem section: "Before you deal with suppliers, customers and business expenses, you still have
  staff to manage", plus six cards with the owner's everyday questions and their answers.
- Seven feature bands with animated sample scenes: attendance, the monthly salary bill, paid vs
  awaiting payment (records only; WOHKAH doesn't send money), leave, branches, team communication
  and staff records. Coming-soon labels still follow `src/lib/copy/features.ts`.
- Industry cards and the four getting-started steps rewritten; closing message "Running a
  business comes with enough headaches. Managing your staff shouldn't be another one."

### Homepage redesign with motion (2026-11-14)

#### Changed
- New homepage: animated hero (staff clocking in, sample data), a moving strip of business types,
  an "exercise book to WOHKAH" story, colour bands with a live scene per feature (attendance,
  salary slip, leave approval, tasks and announcements), a "set up today" band for what works now
  (roles you name yourself), swipeable "who it's for" cards and a bolder closing call to action.
- No invented proof: no customer counts, testimonials or press logos. Sample data and "Coming
  soon" are labelled. All animation stops for visitors who ask their device for less motion, and
  content shows without JavaScript.

### Businesses define their own roles (2026-11-14)

#### Changed
- Owner is the only built-in role. Every other role is the business's own: create, name, choose its
  access, rename or delete it, on every plan (no longer a Growth feature).
- New businesses start with the Owner role only. Existing businesses keep all their roles and
  everyone's access; those roles simply become editable and deletable.
- People can be invited without a role ("Staff portal only").
- The plan's administrator allowance now counts people whose roles give them any access.
- Roles page wording: "Edit access", "Who can do what".

### Departments removed entirely (2026-11-14)

#### Removed
- Departments are gone from WOHKAH: the Department Manager role (holders and pending invitations
  moved to Operations Manager), the `departments.manage` permission, the `departments` table,
  department links on staff records and role assignments, and department-scoped roles. Copies are
  kept in a private archive schema until the product owner confirms they can be dropped.

### Branch allowances corrected; departments removed (2026-11-14)

#### Changed
- Included branches: Free 1, Starter up to 2, Growth up to 5, Business up to 10 (previously
  1/1/1/unlimited), enforced in the database and shown on pricing cards, the comparison table, the
  subscription page, the branch form and upgrade prompts. Work-location allowances are unchanged
  and stay separate.
- At the Business maximum the prompt says it's the most available, without inventing an upgrade.
- Team Access is described as "Your business staff who can sign in to WOHKAH".

#### Removed
- Departments as a plan feature, limit, comparison row, usage meter, upgrade prompt, settings page,
  setup step and marketing claim. Existing department records, columns, the permission and the
  Department Manager role are kept; see docs/PRICING_AUDIT.md §7 for the proposed safe migration.

### Business language cleanup (2026-11-14)

#### Changed
- Customers now see "business account" or "business" instead of "workspace", and "Email address"
  instead of "Work email", across sign-in, registration, password recovery, invitations (page and
  email), onboarding, the business switcher, home, settings, Team Access, roles, subscription,
  errors, the 404 page, the public website, FAQs and terms.
- Login: "Sign in to your WOHKAH account."
- Roles page: permission groups use plain headings ("Business setup", "Team access") and plainer
  permission descriptions. The Owner role, the trial-ended notification and the owner-rule error
  no longer mention a workspace (migration `20261114000100_business_language.sql`, data only).
- Company profile: "Business email address", with a note that any email (Gmail, Yahoo) is fine.

#### Added
- `tests/unit/language.test.ts`: fails the build when disallowed wording appears in customer-facing
  source text. "workspace" and "work email" added to `DISALLOWED_TERMS`.
- The rendered-text language test now also covers password recovery, the business list and mobile
  layouts.
- Developer instructions (AGENTS.md, CLAUDE.md, README) require reading
  PRODUCT_LANGUAGE_AND_POSITIONING.md before changing any customer-facing interface.

### Pricing, trials and subscriptions (2026-11-13)

#### Added
- Approved plans: Free ₦0, Starter ₦5,000, Growth ₦10,000, Business ₦15,000 a month (yearly = 10 ×).
  Active staff allowances 3/10/25/50, enforced in the database; extra staff ₦1,000 a month or ₦12,000
  a year on paid plans; work locations 1/2/5/10 with extra locations at the same price.
- 7-day free trial (no card) of Starter, Growth or Business, from onboarding or the subscription page.
  One per workspace and one per owner every 12 months. Expiry moves the workspace to Free.
- Staff page: add staff, mark as left, archive; choose who stays active when over the allowance;
  paused staff keep their records and can be reactivated.
- Settings → Work locations, Settings → Subscription (plan, usage, trial, plan cards with gains and
  price differences, comparison table, history, payment records) and a checkout page.
- Contextual upgrade prompts for staff, work locations, branches, departments and custom roles.
- Trial reminders as in-app notifications and a dashboard banner, without duplicates.
- Paystack groundwork: invoice creation, server-side verification, signed webhooks, verified-payment
  function. Requires test-mode verification before launch.

#### Changed
- Public pricing shows four plans with "Start with a 7-day free trial. No card required." and a full
  comparison table generated from the same catalogue the database enforces.
- FAQs and terms updated; custom domains are no longer mentioned; no "contact us to upgrade".
- Scale plan withdrawn (history preserved). Settings → Plan redirects to Settings → Subscription.

### Public website and product language (2026-11-12)

#### Added
- `PRODUCT_LANGUAGE_AND_POSITIONING.md`: mandatory audience, positioning and wording rules for every
  screen, email and page; referenced from AGENTS.md, CLAUDE.md, README, ARCHITECTURE and the roadmap.
- Shared customer wording in `src/lib/copy/` (role names, navigation labels, plan feature labels,
  feature release status) and public pricing in `src/lib/plans.ts`, both checked against the database.
- Redesigned public website: navigation, hero, product preview (labelled sample data), problems and
  solution, features with "Coming soon" labels, who it's for, how it works, benefits, pricing with
  monthly/yearly switch and extra-staff example, FAQs, final call to action, footer.
- About, Contact, Privacy (draft) and Terms (draft) pages.
- SEO: page titles and descriptions, Open Graph sharing image, sitemap, robots rules, structured data.
- Tests: website end-to-end tests, a language-policy test on rendered pages, plan maths unit tests.

#### Changed
- Customer-facing wording across the app: "Staff Manager" and "Staff Member" roles (migration
  `20261112000100`), "Team Access" instead of "People", "staff portal", "staff" instead of
  "employees", plan feature labels.

### Phase 1: Foundation and multi-tenancy (2026-11-10)

#### Added
- Next.js 16 app with the WOHKAH brand theme, app shell (desktop sidebar, mobile bottom navigation)
  and marketing page.
- Authentication: registration with email confirmation, login, logout, password reset and change,
  optional TOTP two-step verification, sign-in history, rate limiting.
- Multi-tenancy: company workspaces, membership across several companies, URL-based workspace
  switching, server-resolved tenant context.
- Workspace settings: company profile and working calendar, departments, branches, holidays, plan
  overview, audit log viewer.
- People and access: invitations (email or copyable link), acceptance, suspension and removal,
  six default roles, role assignment, permission matrix, custom roles (Growth and above).
- Database: 8 migrations, RLS on every table, composite foreign keys, escalation guards, owner rule,
  data-driven plan entitlements and limits, append-only audit log, rate-limit store.
- Tests: 58 database security tests, 10 unit tests, 10 end-to-end tests; GitHub Actions CI.
- DEPLOYMENT.md, API_DOCUMENTATION.md, docs/PHASE_1_REPORT.md.

#### Fixed (found by end-to-end testing)
- Sign-out from the account menu.
- Neutral "Page not found" page for workspaces a user can't access.
- Missing confirmation when saving the last branch a plan allows.
- Prefetch renders no longer start session-bound Supabase work.

### Phase 0

### Added
- Phase 0 project audit (`docs/PHASE_0_AUDIT.md`).
- Architecture, database, security and roadmap documents.
- Architecture decision records ADR-0001 to ADR-0008.
- Draft `.env.example` (variable names only) and `.gitignore`.

### Changed
- Service decisions confirmed: Paystack (Flutterwave as the alternative), Resend, Sentry.
- ADR-0005 rewritten: background jobs use Supabase Cron + Supabase Queues instead of Inngest.
- ADR-0008: rate limiting uses a Supabase Postgres table instead of Upstash.
