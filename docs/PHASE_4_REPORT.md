# WOHKAH — Phase 4 Report: Attendance and Work Schedules

**Date:** 2026-12-24.

## 1. Scope and decisions

The product owner's decisions:

| Question | Decision |
|---|---|
| What each plan gets | Free: clock in and out with the location check, who's at work today, each person's history, a monthly summary. Starter: adds working hours, rosters, shift swaps, breaks, late and early flags, correction requests and download. Growth: adds reports across dates and branches, lateness by week, overtime |
| Clocking in away from work | Not allowed. Staff can only clock in at an approved work location; a manager records anyone who can't, by hand, marked as such |
| Work schedules | Regular hours per person, weekly roster shifts that replace them, and shift swaps approved by a manager |
| Photo at clock-in | Optional, switched on per business |

Email remains deferred until the domain is set up.

## 2. Features implemented

**Approved work locations** (Settings → Work locations): a map point and the distance allowed
(10–5,000 m), set by standing at the place and tapping "Use my current location", or typing the
point. A link opens the point on a map to check it.

**Clock in and out** (staff portal → My Attendance → Clock in and out, every plan)
- Before the first clock-in, a notice on how location is used; the acceptance is kept with its
  version. "Your location is only checked when you clock in or out" is on the clock screen.
- One tap reads the phone's position once. Outside an approved work location the staff member sees
  "You're not at an approved work location. You're about 1,112 m from Ikeja shop. Move closer and
  try again, or ask your manager." Weak readings are refused with how to fix them.
- One record per day, one open record at a time, retries counted once.
- Optional photo with the front camera (Settings → Attendance), shrunk on the phone, kept private.
- Records left open for 20 hours are closed as "Didn't clock out".

**Managers** (Attendance and leave)
- Who's at work today, or on any day: in, out, where, time worked, flags; record by hand with a
  reason (not for oneself).
- Each person's month, with a summary, photos and flags. Flags (weak reading, same spot in and out,
  over 16 hours, late, left early, not scheduled) are explained as worth a look, not proof.

**Starter: schedules, breaks and corrections**
- Regular working hours per person, or the business's hours.
- Weekly roster: tap a day to set a shift or a day off; it replaces regular hours for that day.
  Public holidays count as days off.
- My shifts (staff portal): the next two weeks; offer a shift to a colleague (swap or give away);
  the colleague agrees, a manager approves, the roster updates. Notifications at each step.
- Breaks, started and ended at an approved work location, taken off time worked.
- Late, left early and overtime from the schedule, with a grace period (default 10 minutes).
  Who's at work shows who is expected but not in yet, and absences on past days.
- Correction requests from the staff member's history; a manager approves and the record is marked
  corrected.
- CSV download (up to three months).

**Growth: attendance reports** for any dates (up to 62 days) and branch: days worked against days
scheduled, absences, hours, late arrivals with average minutes, leaving early, overtime, records made
by hand or corrected, and late arrivals by week.

Attendance and work schedules are now switched on in menus, the pricing page and feature lists.

## 3. Database changes

Two migrations: `20261224000100_attendance.sql` and `20261224000200_schedules.sql` (details in
`DATABASE_SCHEMA.md`). New permissions `attendance.view` and `attendance.manage` (Owner). New private
bucket `attendance-photos`. Hourly job `wohkah-close-stale-attendance`. People with
`attendance.view` can now read the staff names their attendance belongs to.

## 4. Security and privacy

Listed in `SECURITY.md` ("Attendance: clock in and out"). In short: the database works out who is
clocking in from the session and decides (haversine distance, accuracy threshold, branch locations);
refused attempts are not stored; no client writes to attendance records; events and notice
acceptances are append-only; late and overtime are computed by a trigger, never sent by the browser;
the check is never described as tamper-proof (risk R-4) and flags lead to a conversation.

**DPIA:** drafted in `docs/DPIA_ATTENDANCE_LOCATION.md`. It needs counsel review before customers use
attendance.

## 5. Tests

| Suite | Result |
|---|---|
| Unit (`pnpm test`, includes the customer-language check) | 72 passed |
| Database and RLS (local Postgres) | 159 passed, 2 skipped |
| Database and RLS (CI, real Supabase Postgres) | Passed |
| Typecheck, lint, production build | Passed |
| End-to-end (CI): `attendance.spec.ts` and the existing suites | All passed |

New: `tests/db/attendance.test.ts` (8), `tests/db/schedules.test.ts` (6),
`tests/unit/attendance.test.ts` (6), e2e `attendance.spec.ts` (two journeys on a phone and a desktop,
with language checks on every screen).

**Devices:** CI covers Chromium with Pixel 7 emulation and desktop. Real Android Chrome, iOS Safari
and desktop checks are listed in `docs/DEVICE_TEST_MATRIX.md` and have **not been done yet**.

## 6. Issues found while building

- Saving attendance settings failed: an upsert also tries to update the business id, which clients
  may not change. Replaced with update-then-insert (also for working hours).
- Free plans allow one branch, so the branch test moved to Starter.

## 7. Outstanding issues and follow-ups

- **Counsel review** of the DPIA and the location notice; retention jobs for coordinates and photos
  (Phase 7).
- **Real-device testing** (matrix above).
- **Leave:** absences don't yet know about approved leave (Phase 5).
- **Overnight shifts** (ending after midnight) aren't supported yet; a shift must end the day it
  starts.
- **Photos uploaded for a refused clock-in** stay in storage; cleanup job to add.
- **Email:** swap and correction notices are in-app only until email is set up.
- **Legal review** of electronic signing (Phase 3) still stands.

## 8. CI

GitHub Actions run 51673963920 (workflow_dispatch, commit 3536528): typecheck, lint, unit, build,
database security tests on real Supabase Postgres, and the full end-to-end suite all passed. An
earlier run (51671135140) found the settings save bug in §6, fixed in the next commit.

## 9. Recommended next step

Do the real-device checks on an Android phone and an iPhone at a real work location, and send the
DPIA for review. Then Phase 5 (salaries and leave), where approved leave also feeds attendance.
