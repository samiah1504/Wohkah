import type { Metadata } from "next";
import Link from "next/link";
import { ContactIcon, MapPinOffIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, EmptyState } from "@/components/ui/display";
import { ATTENDANCE_COPY } from "@/lib/copy/attendance";
import { todayIn } from "@/lib/dates";
import { getMyStaffRecordId } from "@/modules/staff/server/queries";
import {
  expectedDays,
  getAttendanceSettings,
  openBreak,
  locationNames,
  myClockState,
} from "@/modules/attendance/server/queries";
import { BreakButton, ClockButton, LocationNotice } from "@/modules/attendance/components/clock";
import { hasFeature } from "@/lib/entitlements";
import { StatusBadge, timeIn } from "@/modules/attendance/components/records";

export const metadata: Metadata = { title: ATTENDANCE_COPY.clockTitle };

export default function ClockPage(props: PageProps<"/w/[slug]/attendance/clock">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const tz = ctx.company.timezone;
        const header = (
          <PageHeader
            title={ATTENDANCE_COPY.clockTitle}
            description="Clock in when you arrive at work and clock out when you leave."
          />
        );
        const employeeId = await getMyStaffRecordId(ctx);
        if (!employeeId) {
          return (
            <>
              {header}
              <EmptyState
                icon={<ContactIcon />}
                title="No staff record linked to your sign-in"
                description="When the business links your staff record to your sign-in, you can clock in here."
              />
            </>
          );
        }
        const today = todayIn(tz);
        const [state, settings, locations] = await Promise.all([
          myClockState(ctx, employeeId, today),
          getAttendanceSettings(ctx),
          locationNames(ctx),
        ]);
        if (!state.acceptedNotice) {
          return (
            <>
              {header}
              <div className="max-w-xl">
                <LocationNotice slug={slug} />
              </div>
            </>
          );
        }
        if (locations.usable === 0) {
          return (
            <>
              {header}
              <EmptyState
                icon={<MapPinOffIcon />}
                title="No approved work location yet"
                description="Your business hasn't set up where staff can clock in. Ask your manager."
              />
            </>
          );
        }
        const record = state.open ?? state.today;
        const scheduling = hasFeature(ctx, "full_attendance");
        const [expected, breakSince] = await Promise.all([
          scheduling ? expectedDays(ctx, today, today) : Promise.resolve([]),
          scheduling && state.open ? openBreak(state.open.id) : Promise.resolve(null),
        ]);
        const mine = expected.find((e) => e.employee_id === employeeId);
        const where = (id: string | null) => (id && locations.names.get(id)) || "";
        return (
          <>
            {header}
            <div className="grid max-w-md gap-4">
              <Card>
                <CardContent className="grid gap-4 p-5">
                  {mine ? (
                    <p className="text-muted-foreground text-sm">
                      {mine.scheduled && mine.starts_at && mine.ends_at
                        ? `Today you're expected ${timeIn(mine.starts_at, tz)} to ${timeIn(mine.ends_at, tz)}.`
                        : mine.source === "holiday"
                          ? "Today is a public holiday."
                          : mine.source === "leave"
                            ? "You're on leave today."
                            : "Today is a day off for you."}
                    </p>
                  ) : null}
                  {record ? (
                    <div className="grid gap-1">
                      <div className="flex items-center gap-2">
                        <StatusBadge record={record} />
                      </div>
                      <p className="text-sm">
                        In at <strong>{timeIn(record.clock_in_at, tz)}</strong>
                        {where(record.in_location_id) ? `, ${where(record.in_location_id)}` : ""}
                        {record.clock_out_at ? (
                          <>
                            {" "}
                            · Out at <strong>{timeIn(record.clock_out_at, tz)}</strong>
                          </>
                        ) : null}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm">You haven&apos;t clocked in today.</p>
                  )}
                  {breakSince ? (
                    <p className="text-sm font-medium">
                      On a break since {timeIn(breakSince, tz)}.
                    </p>
                  ) : null}
                  {/* Always in this place, so its confirmation survives the refresh. */}
                  <ClockButton
                    slug={slug}
                    action={state.open ? "out" : state.today ? null : "in"}
                    requirePhoto={settings.requirePhoto}
                  />
                  {state.open && scheduling ? (
                    <BreakButton slug={slug} onBreak={Boolean(breakSince)} />
                  ) : null}
                  {!state.open && state.today ? (
                    <p className="text-muted-foreground text-sm">
                      You&apos;re done for today. If something is wrong, ask your manager to fix
                      your record.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
              <Link
                href={`/w/${slug}/attendance/history`}
                className="text-primary text-sm underline-offset-4 hover:underline"
              >
                See your attendance history
              </Link>
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
