# WOHKAH — Phase 3 Report: New Staff Setup, Forms, Hiring and Reminders

**Date:** 2026-12-21. Completes Phase 3 together with
[the contracts, signing and job descriptions report](PHASE_3_CONTRACTS_REPORT.md).

## 1. Scope and decisions

The product owner's decisions for this part:

| Question | Decision |
|---|---|
| Which plans get hiring | Growth and above (new plan feature `recruitment`) |
| How applications arrive | Both: a public application link per job (with CV), and adding applicants by hand |
| Can new staff change their own record | No. They submit their details; a manager approves them into the record |
| Forms | A form builder with starter forms, built now |

## 2. Features implemented

**New staff setup** (Starter and above, People → New staff setup)
- Reusable checklists, three starter checklists (standard, shop, driver).
- Items for the staff member or the manager: tasks, documents to collect, a contract to sign, a job
  description to confirm, a form to fill in. Due dates count from the start date.
- Staff see their part under "Getting started" in the staff portal and upload requested documents
  there. Managers mark items done, ask again or mark them not needed. Progress on the staff record.

**Forms** (Starter and above, People → Forms)
- Builder with nine question types and four starter forms (Staff details, Guarantor details, Uniform
  and equipment, Health and emergency).
- Questions can be linked to staff record fields. Answers are saved to the record only when a manager
  approves; private details need private-details access. Managers can send answers back with a note.
- Forms can be sent to many staff at once, or added to a setup checklist.

**Hiring** (Growth and above, People → Hiring)
- Job openings (draft, taking applications, closed) with type of work, branch, location, pay,
  closing date and description.
- A public application page per job: name, email address, phone, optional CV (PDF, Word, JPG or
  PNG up to 5 MB), optional message, and consent. No account needed. Works on phones.
- Applicants added by hand, with a CV.
- Stages (New, Shortlisted, Interview, Offer made, Not selected, Withdrew), 5-star rating, notes,
  history, filters by stage.
- Interviews with date, time, place and interviewers. Interviewers are notified, see only their
  applicants, and record a recommendation, score and notes.
- Hire: creates the staff record (subject to the plan's staff limit) and points to new staff setup and
  the staff portal invitation.
- Delete an applicant with their CV and history on request.

**Reminders** (hourly): setup items and forms due tomorrow or overdue, answers waiting for review for
two days, interviews tomorrow, job openings closing tomorrow. In-app only for now; each is sent once.

## 3. Database changes

Four migrations: `20261221000100_new_staff_setup.sql`, `20261221000200_forms.sql`,
`20261221000300_recruitment.sql`, `20261221000400_reminders.sql`. Details in `DATABASE_SCHEMA.md`.
New permission `recruitment.manage` ("Manage hiring", Owner). New plan feature `recruitment`.
New private storage bucket `applicant-cvs`.

## 4. Security measures

Listed in `SECURITY.md` ("New staff setup, forms and hiring"). In short: RLS on every new table;
status changes only through functions; staff never write to their own record; interviewers see only
their applicants; CVs private with short signed links. Public applications use a new service-role
allow-list entry, `src/lib/applications`, limited to three operations, behind rate limits, consent and
a honeypot.

## 5. Tests

| Suite | Result |
|---|---|
| Unit (`pnpm test`, includes the customer-language check) | 66 passed |
| Database and RLS (local Postgres) | 145 passed, 2 skipped (storage checks run in CI) |
| Database and RLS (CI, real Supabase Postgres) | Passed |
| Typecheck, lint, production build | Passed |
| End-to-end (CI): `new-staff.spec.ts`, `forms.spec.ts`, `hiring.spec.ts` and the existing suites | All passed |

New: `tests/db/staff-setup.test.ts`, `forms.test.ts`, `recruitment.test.ts`, `reminders.test.ts`;
`tests/unit/forms.test.ts`, `recruitment.test.ts`; e2e `new-staff.spec.ts`, `forms.spec.ts`,
`hiring.spec.ts` (each also checks screens for disallowed words).

## 6. Issues found while building

- A check inside a trigger never ran because definer functions don't see the client role; replaced
  with a check constraint.
- Dialog success messages were lost when the action changed the row holding the dialog; toasts now
  fire inside the action wrapper.
- Form answers didn't load on the review page: the database returns them as a list. Fixed.
- Email comparison inside a function with an empty search path was case-sensitive; fixed with
  `lower()` on both sides.

## 7. Outstanding issues and follow-ups

- **Email:** reminders, new applications and interview notices are in-app only. Emails need a domain,
  Resend (`RESEND_API_KEY`, `EMAIL_FROM`) and the queue worker (ADR-0005 note). Applicants get no
  confirmation email yet; the page confirms the application.
- **Unsent CVs:** a CV uploaded without the form being sent stays in storage; cleanup job to add.
- **Legal review** of electronic signing (from the contracts report) still stands.
- Interviewers who don't manage hiring reach their interviews through notifications and the Hiring
  page link; there's no menu entry for them in the staff portal yet.

## 8. CI

GitHub Actions run 50788717438 (workflow_dispatch): typecheck, lint, unit, build, database security
tests on real Supabase Postgres, and the full end-to-end suite all passed. Fixes made on the way
(§6, plus test locators for text that appears twice) are in the branch history.

## 9. Recommended next step

Buy the domain and set up Resend so invitations, signing codes and reminders are emailed, then
start Phase 4 (attendance and work schedules).
