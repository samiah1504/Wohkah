import type { Metadata } from "next";
import { CalendarCheckIcon, ContactIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/display";
import { ATTENDANCE_COPY } from "@/lib/copy/attendance";
import { todayIn } from "@/lib/dates";
import { getMyStaffRecordId } from "@/modules/staff/server/queries";
import {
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
        const [records, locations] = await Promise.all([
          recordsFor(ctx, employeeId, from, to),
          locationNames(ctx),
        ]);
        const photos = await photoUrls(
          records.flatMap((r) =>
            [r.in_photo_path, r.out_photo_path].filter((p): p is string => !!p),
          ),
        );
        return (
          <>
            {header}
            <div className="grid gap-4">
              <MonthNav
                month={month}
                current={current}
                hrefFor={(m) => `/w/${ctx.company.slug}/attendance/history?month=${m}`}
              />
              <SummaryCards summary={summarise(records)} />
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
