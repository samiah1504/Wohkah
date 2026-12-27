import type { Metadata } from "next";
import { TenantPage } from "@/components/shell/tenant-page";
import { ActionButton } from "@/components/action-forms";
import { Badge } from "@/components/ui/display";
import { LEAVE_COPY, daysLabel } from "@/lib/copy/leave";
import { leaveTypes } from "@/modules/leave/server/queries";
import { setLeaveTypeArchived } from "@/modules/leave/server/actions";
import { LeaveTypeDialog } from "@/modules/leave/components/leave-forms";

export const metadata: Metadata = { title: LEAVE_COPY.typesTitle };

export default function LeaveSettingsPage(props: PageProps<"/w/[slug]/settings/leave">) {
  return (
    <TenantPage params={props.params} anyOf={["leave.manage"]}>
      {async (ctx) => {
        const slug = ctx.company.slug;
        const types = await leaveTypes(ctx, { includeArchived: true });
        return (
          <div className="grid max-w-2xl gap-6">
            <div className="grid gap-1">
              <h2 className="font-heading text-xl font-bold">{LEAVE_COPY.typesTitle}</h2>
              <p className="text-muted-foreground text-sm">
                Each staff member gets the year&apos;s days on 1 January. Someone who starts during
                the year gets a share for the months left. Unused days move into the next year up to
                the limit you set.
              </p>
            </div>
            <div>
              <LeaveTypeDialog slug={slug} />
            </div>
            <ul className="grid gap-2">
              {types.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                >
                  <span className="grow">
                    <strong>{t.name}</strong>{" "}
                    {t.archived_at ? <Badge variant="neutral">Archived</Badge> : null}
                    {!t.paid ? <Badge variant="neutral">Unpaid</Badge> : null}
                    <span className="text-muted-foreground block">
                      {t.days_per_year === null
                        ? "No yearly limit"
                        : `${daysLabel(t.days_per_year)} a year` +
                          (t.carry_over_max
                            ? `, up to ${daysLabel(t.carry_over_max)} carried over`
                            : ", nothing carried over")}
                    </span>
                  </span>
                  {!t.archived_at ? (
                    <LeaveTypeDialog
                      slug={slug}
                      type={{
                        id: t.id,
                        name: t.name,
                        daysPerYear: t.days_per_year,
                        carryOverMax: t.carry_over_max,
                        paid: t.paid,
                      }}
                    />
                  ) : null}
                  <ActionButton
                    action={setLeaveTypeArchived}
                    hidden={{ slug, id: t.id, archive: t.archived_at ? "false" : "true" }}
                    variant="ghost"
                    confirm={
                      t.archived_at
                        ? undefined
                        : "Archive this type? Staff can't ask for it any more. Past leave and balances are kept."
                    }
                  >
                    {t.archived_at ? "Restore" : "Archive"}
                  </ActionButton>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </TenantPage>
  );
}
