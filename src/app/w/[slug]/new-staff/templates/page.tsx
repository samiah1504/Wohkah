import type { Metadata } from "next";
import Link from "next/link";
import { ListChecksIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { TenantPage } from "@/components/shell/tenant-page";
import { ActionButton } from "@/components/action-forms";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { Alert } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/entitlements";
import { featurePrompt } from "@/lib/upgrade";
import { formatDate } from "@/lib/dates";
import { SETUP_COPY, STARTER_SETUPS } from "@/lib/copy/setup";
import { listSetupTemplates } from "@/modules/staff-setup/server/queries";
import { setSetupTemplateArchived } from "@/modules/staff-setup/server/actions";
import { SetupNav } from "@/modules/staff-setup/components/nav";

export const metadata: Metadata = { title: SETUP_COPY.templatesTitle };

export default function SetupTemplatesPage(props: PageProps<"/w/[slug]/new-staff/templates">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        const base = `/w/${slug}/new-staff/templates`;
        const showArchived = sp.archived === "1";
        const templates = await listSetupTemplates(ctx, true);
        const active = templates.filter((t) => !t.archived_at);
        const archived = templates.filter((t) => t.archived_at);
        const featureOn = hasFeature(ctx, "advanced_onboarding");
        return (
          <>
            <PageHeader
              title={SETUP_COPY.title}
              description={SETUP_COPY.templatesDescription}
              actions={
                featureOn ? (
                  <Button asChild>
                    <Link href={`${base}/new`}>
                      <PlusIcon /> New checklist
                    </Link>
                  </Button>
                ) : null
              }
            />
            <SetupNav slug={slug} current="checklists" showChecklists />
            <div className="grid gap-8">
              {sp.saved === "1" ? <Alert variant="success">Checklist saved.</Alert> : null}
              {!featureOn ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : null}

              <section aria-labelledby="yours" className="grid gap-3">
                <h2 id="yours" className="font-heading text-walnut text-lg font-bold">
                  Your checklists
                </h2>
                {active.length === 0 ? (
                  <p className="bg-surface text-muted-foreground rounded-xl border px-5 py-6 text-sm">
                    No checklists yet. Start from one of the starter checklists below, or make your
                    own.
                  </p>
                ) : (
                  <ul className="bg-surface divide-y rounded-xl border">
                    {active.map((t) => (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <Link
                          href={`${base}/${t.id}`}
                          className="flex min-w-0 items-center gap-3 hover:underline"
                        >
                          <ListChecksIcon className="text-walnut size-4 shrink-0" aria-hidden />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{t.name}</span>
                            {t.description ? (
                              <span className="text-muted-foreground block truncate text-xs">
                                {t.description}
                              </span>
                            ) : null}
                          </span>
                        </Link>
                        <span className="flex items-center gap-3">
                          <span className="text-muted-foreground text-xs">
                            {t.itemCount} item{t.itemCount === 1 ? "" : "s"} · updated{" "}
                            {formatDate(t.updated_at.slice(0, 10))}
                          </span>
                          <ActionButton
                            action={setSetupTemplateArchived}
                            hidden={{ slug, id: t.id, archive: "true" }}
                            variant="ghost"
                          >
                            Archive
                          </ActionButton>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {archived.length ? (
                  showArchived ? (
                    <ul className="bg-surface divide-y rounded-xl border opacity-80">
                      {archived.map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-3 px-5 py-3"
                        >
                          <span className="text-muted-foreground truncate">{t.name}</span>
                          <ActionButton
                            action={setSetupTemplateArchived}
                            hidden={{ slug, id: t.id, archive: "false" }}
                            variant="ghost"
                          >
                            Restore
                          </ActionButton>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Link
                      href={`${base}?archived=1`}
                      className="text-muted-foreground w-fit text-sm hover:underline"
                    >
                      Show {archived.length} archived
                    </Link>
                  )
                ) : null}
              </section>

              <section aria-labelledby="starters" className="grid gap-3">
                <div>
                  <h2 id="starters" className="font-heading text-walnut text-lg font-bold">
                    Starter checklists
                  </h2>
                  <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
                    Ready-made checklists to start from. Change anything before you save.
                  </p>
                </div>
                <ul className="grid gap-3 sm:grid-cols-3">
                  {STARTER_SETUPS.map((s) => (
                    <li key={s.key} className="bg-surface flex flex-col rounded-xl border p-5">
                      <SparklesIcon className="text-primary size-5" aria-hidden />
                      <h3 className="mt-3 font-semibold">{s.name}</h3>
                      <p className="text-muted-foreground mt-1 flex-1 text-sm">{s.description}</p>
                      <p className="text-muted-foreground mt-3 text-xs">{s.items.length} items</p>
                      {featureOn ? (
                        <Button asChild variant="outline" size="sm" className="mt-4 w-fit">
                          <Link href={`${base}/new?starter=${s.key}`}>Use this checklist</Link>
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        );
      }}
    </TenantPage>
  );
}
