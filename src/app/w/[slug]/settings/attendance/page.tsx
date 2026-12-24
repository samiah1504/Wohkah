import type { Metadata } from "next";
import { TenantPage } from "@/components/shell/tenant-page";
import { hasFeature } from "@/lib/entitlements";
import { getAttendanceSettings } from "@/modules/attendance/server/queries";
import { AttendanceSettingsForm } from "@/modules/attendance/components/manage";

export const metadata: Metadata = { title: "Attendance settings" };

export default function AttendanceSettingsPage(props: PageProps<"/w/[slug]/settings/attendance">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.manage"]}>
      {async (ctx) => {
        const settings = await getAttendanceSettings(ctx);
        return (
          <div className="grid gap-4">
            <p className="text-muted-foreground max-w-xl text-sm">
              Staff can clock in only at an approved work location. Set the places and how far from
              them staff may be under Work locations.
            </p>
            <AttendanceSettingsForm
              slug={ctx.company.slug}
              requirePhoto={settings.requirePhoto}
              maxAccuracyM={settings.maxAccuracyM}
              graceMinutes={hasFeature(ctx, "full_attendance") ? settings.graceMinutes : null}
            />
          </div>
        );
      }}
    </TenantPage>
  );
}
