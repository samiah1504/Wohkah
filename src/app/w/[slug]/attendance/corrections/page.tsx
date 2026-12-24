import type { Metadata } from "next";
import { CheckCircle2Icon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { PageHeader } from "@/components/shell/page-header";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { ActionButton } from "@/components/action-forms";
import { Badge, EmptyState } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate } from "@/lib/dates";
import { ATTENDANCE_COPY, CORRECTION_STATUS } from "@/lib/copy/attendance";
import { corrections, staffNames } from "@/modules/attendance/server/queries";
import { timeIn } from "@/modules/attendance/components/records";
import { decideCorrection } from "@/modules/attendance/server/actions";

export const metadata: Metadata = { title: ATTENDANCE_COPY.correctionsTitle };

export default function CorrectionsPage(props: PageProps<"/w/[slug]/attendance/corrections">) {
  return (
    <TenantPage params={props.params} anyOf={["attendance.view"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const tz = ctx.company.timezone;
        const header = (
          <PageHeader
            title={ATTENDANCE_COPY.correctionsTitle}
            description="Staff who forgot to clock in or out, or whose times were wrong, ask for a correction here. Approving one updates their record and marks it as corrected."
          />
        );
        if (!hasFeature(ctx, "full_attendance")) {
          return (
            <>
              {header}
              <UpgradePrompt
                prompt={featurePrompt(slug, ctx.plan.code, "full_attendance")}
                canManage={can(ctx, "subscription.manage")}
              />
            </>
          );
        }
        const [all, staff] = await Promise.all([corrections(ctx), staffNames(ctx)]);
        const names = new Map(staff.map((s) => [s.id, s.full_name]));
        const canManage = can(ctx, "attendance.manage");
        const pending = all.filter((c) => c.status === "pending");
        const decided = all.filter((c) => c.status !== "pending").slice(0, 30);
        const row = (c: (typeof all)[number], actions: boolean) => {
          const st = CORRECTION_STATUS[c.status]!;
          const own = staff.find((s) => s.id === c.employee_id)?.member_id === ctx.memberId;
          return (
            <li key={c.id} className="grid gap-2 rounded-lg border p-3 text-sm">
              <span>
                <strong>{names.get(c.employee_id) ?? "Staff member"}</strong>,{" "}
                {formatDate(c.work_date)}: in {timeIn(c.clock_in_at, tz)}, out{" "}
                {timeIn(c.clock_out_at, tz)} <Badge variant={st.variant}>{st.label}</Badge>
                <span className="text-muted-foreground block">{c.reason}</span>
              </span>
              {actions && canManage && !own ? (
                <span className="flex gap-2">
                  <ActionButton
                    action={decideCorrection}
                    hidden={{ slug, id: c.id, answer: "yes" }}
                    variant="default"
                  >
                    Approve
                  </ActionButton>
                  <ActionButton
                    action={decideCorrection}
                    hidden={{ slug, id: c.id, answer: "no" }}
                    variant="ghost"
                  >
                    Decline
                  </ActionButton>
                </span>
              ) : null}
            </li>
          );
        };
        return (
          <>
            {header}
            <div className="grid max-w-2xl gap-8">
              <section aria-labelledby="waiting" className="grid gap-2">
                <h2 id="waiting" className="font-heading text-lg font-bold">
                  Waiting for you
                </h2>
                {pending.length ? (
                  <ul className="grid gap-2">{pending.map((c) => row(c, true))}</ul>
                ) : (
                  <EmptyState
                    icon={<CheckCircle2Icon />}
                    title="Nothing to review"
                    description="New correction requests will show here."
                  />
                )}
              </section>
              {decided.length ? (
                <section aria-labelledby="done" className="grid gap-2">
                  <h2 id="done" className="font-heading text-lg font-bold">
                    Answered
                  </h2>
                  <ul className="grid gap-2">{decided.map((c) => row(c, false))}</ul>
                </section>
              ) : null}
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
