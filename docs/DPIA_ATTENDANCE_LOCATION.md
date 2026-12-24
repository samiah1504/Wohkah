# Data Protection Impact Assessment: staff location at clock-in and clock-out

**Status:** engineering draft, 2026-12-24. **Must be reviewed by qualified counsel before WOHKAH
attendance is offered to customers** (SECURITY.md section 5). This draft records what the software
does, so the review starts from facts.

**Law:** Nigeria Data Protection Act 2023 (NDPA) and the NDPC's General Application and
Implementation Directive. A DPIA is required because the processing uses location data about
staff, who are in an unequal position to the business that employs them.

**Roles:** each customer business is the **controller** of its staff's data. WOHKAH (Crift
Concepts) is the **processor**, acting on the business's instructions under the Data Processing
Agreement.

## 1. What is processed

| Item | When | Stored | Who can see it |
|---|---|---|---|
| Position (latitude and longitude, 6 decimals, about 0.1 m) | Only when the staff member taps Clock in, Clock out, Start a break or End break, and only if they are accepted | `attendance_events` | The staff member; people the business gives `attendance.view` for that person's branch |
| Accuracy the phone reports (metres) | Same | `attendance_events` | Same |
| Distance from the nearest approved work location, and which one | Same | `attendance_events`, `attendance_records` | Same |
| Time of each clock action | Same | Same | Same |
| Browser name (user agent) | Clock in and out | `attendance_events` | Same |
| Photo (optional, off by default, switched on per business) | Clock in and out | Private bucket `attendance-photos` | Same, through links that expire after 5 minutes |
| Acceptance of the location notice, with its version and time | Once per notice version | `attendance_notice_acceptances` | Same |
| Work schedule, late, left early, overtime (Starter and above) | Worked out from the records | `attendance_records`, `shifts`, `staff_work_hours` | Same |

**Not processed:** any position when the staff member hasn't tapped a clock button; background or
continuous location; refused attempts (an attempt outside an approved work location or with a weak
reading is refused and **nothing is stored**); positions of anyone who isn't clocking in.

Approved work locations (a point and a radius, set by the business) are business data, not personal
data.

## 2. Purpose and lawful basis

- **Purpose:** confirm that a staff member clocking in or out is at one of the business's approved
  work locations, so attendance records are reliable; work out hours, late arrivals and overtime.
- **Lawful basis (for the controller to confirm):** performance of the employment contract (time
  worked), legal obligation where hours or pay depend on it, and legitimate interest in reliable
  attendance. Consent is **not** relied on, because consent from staff to the business that employs them is
  rarely free. The in-app acceptance records that the staff member was **informed**; it is not
  consent.
- **Photos:** a business that switches photos on must have its own justification (identity
  confirmation where buddy clock-in is a real problem) and tell staff first. The setting says so.

## 3. Necessity and proportionality

- Location is read **only at the moment of the action**, never in the background. The notice and the
  clock screen both say so ("Your location is only checked when you clock in or out").
- The check happens **on the server**; the phone sends one reading. Staff see why a clock-in was
  refused (how far away they are) and can always be recorded by hand by a manager, so nobody is
  locked out of being paid for work.
- Each business decides its own locations and radius, and the accuracy needed (20–500 m).
- The minimum needed is kept: coordinates, accuracy and distance, so a disputed clock-in can be
  checked. Retention (section 6) proposes reducing coordinates after a period.
- Photos are optional and off by default.

## 4. Risks to staff and how they are reduced

| Risk | Likelihood / severity before | What reduces it | After |
|---|---|---|---|
| Location used to follow staff outside work | Medium / high | No background location in the product; positions only on a tap; refused attempts not stored; stated in the notice | Low / high |
| Unfair treatment because GPS was wrong (weak signal indoors) | Medium / medium | Accuracy threshold refuses weak readings instead of recording a wrong place; radius set by the business; flags are "worth a look", never penalties; the product tells managers flags don't prove anything; manual records and corrections | Low / medium |
| Staff penalised on the assumption the check can't be fooled | Medium / medium | The product never claims the check is tamper-proof (Phase 0 risk R-4); flags (same spot in and out, weak reading, very long shift) prompt a conversation | Low / medium |
| Colleagues or other managers seeing location data | Medium / medium | Row-level security: only the person and people with `attendance.view` for their branch; attendance tables have no client write access; changes are audited | Low / medium |
| Other businesses seeing it | Low / high | Every row carries its business; RLS on every table; tested in `tests/db/attendance.test.ts` | Very low / high |
| Photos leaking | Low / high | Private bucket, folder per business and person, storage policies, 5-minute links, off by default | Low / medium |
| Keeping data longer than needed | Medium / medium | Retention schedule (Phase 7) with coordinate reduction | Low / medium |
| Data leaving Nigeria | Certain / medium | Hosting region and transfer safeguards documented (SECURITY.md section 5); DPA | Controlled |

## 5. Staff rights

- **Informed:** the location notice before the first clock-in (`src/lib/copy/attendance.ts`,
  version 1); a new version must be accepted again.
- **Access:** staff see their own records, times, work location and photos in the staff portal
  (My attendance history). A full export of their data is planned with the data rights work.
- **Correction:** correction requests (Starter and above) or a manager's record by hand; both are
  marked on the record.
- **Objection and erasure:** handled by the controller; the processor supports deletion subject to
  statutory retention (Phase 7 workflow).

## 6. Retention (proposed, to be confirmed in Phase 7)

- Attendance records (times, status): the period the business needs for pay and employment records.
- Coordinates and accuracy in `attendance_events`: proposal to reduce to the distance and outcome
  after 90 days, keeping the record's validity.
- Photos: proposal 30 days, then deleted.
- Refused attempts: never stored.

## 7. Outstanding before customers use attendance

1. Counsel review of this DPIA, the notice text and the lawful bases.
2. Data Processing Agreement wording covering location and photos.
3. Retention jobs (Phase 7) for coordinates and photos.
4. A customer-facing guide telling businesses to inform staff before switching on photos.
5. Real-device testing (docs/DEVICE_TEST_MATRIX.md).

## 8. Sign-off

| Role | Name | Date | Decision |
|---|---|---|---|
| Engineering (draft) | WOHKAH engineering | 2026-12-24 | Draft complete |
| Legal counsel | | | |
| Product owner (Crift Concepts) | | | |
