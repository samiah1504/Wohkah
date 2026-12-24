import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheckIcon } from "lucide-react";
import { z } from "zod";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/display";
import { FLAG_HINT } from "@/lib/copy/attendance";
import { todayIn } from "@/lib/dates";
import {
  locationNames,
  monthRange,
  photoUrls,
  recordsFor,
  staffName,
  summarise,
} from "@/modules/attendance/server/queries";
import { MonthNav, RecordsTable, SummaryCards } from "@/modules/attendance/components/records";

export const metadata: Metadata = { title: "Staff attendance" };

export default function StaffAttendancePage(props: PageProps<"/w/[slug]/attendance/staff/[id]">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.view"]}>
      {async (ctx) => {
        const { id } = await props.params;
        if (!z.uuid().safeParse(id).success) notFound();
        const staff = await staffName(ctx, id);
        if (!staff) notFound();
        const sp = await props.searchParams;
        const current = todayIn(ctx.company.timezone).slice(0, 7);
        const month =
          typeof sp.month === "string" &&
          /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) &&
          sp.month <= current
            ? sp.month
            : current;
        const { from, to } = monthRange(month);
        const [records, locations] = await Promise.all([
          recordsFor(ctx, id, from, to),
          locationNames(ctx),
        ]);
        const photos = await photoUrls(
          records.flatMap((r) =>
            [r.in_photo_path, r.out_photo_path].filter((p): p is string => !!p),
          ),
        );
        const slug = ctx.company.slug;
        return (
          <>
            <PageHeader
              title={`${staff.full_name}: attendance`}
              description={
                <Link
                  href={`/w/${slug}/attendance/today`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Back to who&apos;s at work
                </Link>
              }
            />
            <div className="grid gap-4">
              <MonthNav
                month={month}
                current={current}
                hrefFor={(m) => `/w/${slug}/attendance/staff/${id}?month=${m}`}
              />
              <SummaryCards summary={summarise(records)} />
              {records.some((r) => r.flags.length > 0) ? (
                <p className="text-muted-foreground text-xs">{FLAG_HINT}</p>
              ) : null}
              {records.length === 0 ? (
                <EmptyState
                  icon={<CalendarCheckIcon />}
                  title="No attendance this month"
                  description="Days they clock in will show here."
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
