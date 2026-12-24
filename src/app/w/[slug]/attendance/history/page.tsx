import type { Metadata } from "next";
import { CalendarCheckIcon, ContactIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/display";
import { ATTENDANCE_COPY } from "@/lib/copy/attendance";
import { todayIn } from "@/lib/dates";
import { getMyStaffRecordId } from "@/modules/staff/server/queries";
import { hasFeature } from "@/lib/entitlements";
import { formatDate } from "@/lib/dates";
import { CORRECTION_STATUS } from "@/lib/copy/attendance";
import { Badge } from "@/components/ui/display";
import { ActionButton } from "@/components/action-forms";
import { CorrectionDialog } from "@/modules/attendance/components/schedule";
import { cancelCorrection } from "@/modules/attendance/server/actions";
import { timeIn } from "@/modules/attendance/components/records";
import {
  corrections,
  locationNames,
  monthRange,
  photoUrls,
  recordsFor,
  summarise,
} from "@/modules/attendance/server/queries";
import { MonthNav, RecordsTable, SummaryCards } from "@/modules/attendance/components/records";

export const metadata: Metadata = { title: ATTENDANCE_COPY.historyTitle };

export default function HistoryPage(props: PageProps<"/w/[slug]/attendance/history">) {
  return (
    <TenantPage params={props.params}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const current = todayIn(ctx.company.timezone).slice(0, 7);
        const month =
          typeof sp.month === "string" &&
          /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) &&
          sp.month <= current
            ? sp.month
            : current;
        const header = (
          <PageHeader
            title={ATTENDANCE_COPY.historyTitle}
            description="The days you clocked in and out, and your monthly summary."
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
                description="When the business links your staff record to your sign-in, your attendance shows here."
              />
            </>
          );
        }
        const { from, to } = monthRange(month);
        const scheduling = hasFeature(ctx, "full_attendance");
        const [records, locations, myCorrections] = await Promise.all([
          recordsFor(ctx, employeeId, from, to),
          locationNames(ctx),
          scheduling ? corrections(ctx, { employeeId }) : Promise.resolve([]),
        ]);
        const tz = ctx.company.timezone;
        const recent = myCorrections.slice(0, 5);
        const photos = await photoUrls(
          records.flatMap((r) =>
            [r.in_photo_path, r.out_photo_path].filter((p): p is string => !!p),
          ),
        );
        return (
          <>
            {header}
            <div className="grid gap-4">
              {scheduling ? (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="text-muted-foreground max-w-md text-sm">
                    Forgot to clock in or out? Ask for a correction and your manager will check it.
                  </p>
                  <CorrectionDialog slug={ctx.company.slug} today={todayIn(tz)} />
                </div>
              ) : null}
              {recent.length ? (
                <section aria-labelledby="my-corrections" className="grid gap-2">
                  <h2 id="my-corrections" className="text-sm font-semibold">
                    Your correction requests
                  </h2>
                  <ul className="grid gap-2">
                    {recent.map((c) => {
                      const st = CORRECTION_STATUS[c.status]!;
                      return (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                        >
                          <span>
                            {formatDate(c.work_date)}: {timeIn(c.clock_in_at, tz)} to{" "}
                            {timeIn(c.clock_out_at, tz)}{" "}
                            <Badge variant={st.variant}>{st.label}</Badge>
                            {c.decision_note ? (
                              <span className="text-muted-foreground block text-xs">
                                {c.decision_note}
                              </span>
                            ) : null}
                          </span>
                          {c.status === "pending" ? (
                            <ActionButton
                              action={cancelCorrection}
                              hidden={{ slug: ctx.company.slug, id: c.id }}
                              variant="ghost"
                            >
                              Cancel
                            </ActionButton>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
              <MonthNav
                month={month}
                current={current}
                hrefFor={(m) => `/w/${ctx.company.slug}/attendance/history?month=${m}`}
              />
              <SummaryCards summary={summarise(records)} withSchedule={scheduling} />
              {records.length === 0 ? (
                <EmptyState
                  icon={<CalendarCheckIcon />}
                  title="No attendance this month"
                  description="Days you clock in will show here."
                />
              ) : (
                <RecordsTable
                  records={records}
                  locations={locations.names}
                  timeZone={ctx.company.timezone}
                  photos={photos}
                />
              )}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
