import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardListIcon, LockIcon, PlusIcon, SparklesIcon } from "lucide-react";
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
import { FORMS_COPY, STARTER_FORMS } from "@/lib/copy/forms";
import { listForms, staffForForms } from "@/modules/forms/server/queries";
import { setFormArchived } from "@/modules/forms/server/actions";
import { AssignFormDialog } from "@/modules/forms/components/form-actions";
import { FormsNav } from "@/modules/forms/components/nav";

export const metadata: Metadata = { title: FORMS_COPY.libraryTitle };

export default function FormLibraryPage(props: PageProps<"/w/[slug]/forms/library">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.manage"]}>
      {async (ctx) => {
        const sp = await props.searchParams;
        const slug = ctx.company.slug;
        const base = `/w/${slug}/forms/library`;
        const featureOn = hasFeature(ctx, "advanced_onboarding");
        const [forms, staff] = await Promise.all([
          listForms(ctx, true),
          featureOn ? staffForForms(ctx) : Promise.resolve([]),
        ]);
        const active = forms.filter((f) => !f.archived_at);
        const archived = forms.filter((f) => f.archived_at);
        return (
          <>
            <PageHeader
              title={FORMS_COPY.title}
              description={FORMS_COPY.description}
              actions={
                featureOn ? (
                  <Button asChild>
                    <Link href={`${base}/new`}>
                      <PlusIcon /> New form
                    </Link>
                  </Button>
                ) : null
              }
            />
            <FormsNav slug={slug} current="library" showLibrary />
            <div className="grid gap-8">
              {sp.saved === "1" ? <Alert variant="success">Form saved.</Alert> : null}
              {!featureOn ? (
                <UpgradePrompt
                  prompt={featurePrompt(slug, ctx.plan.code, "advanced_onboarding")}
                  canManage={can(ctx, "subscription.manage")}
                />
              ) : null}
              <section aria-labelledby="yours" className="grid gap-3">
                <h2 id="yours" className="font-heading text-walnut text-lg font-bold">
                  {FORMS_COPY.libraryTitle}
                </h2>
                {active.length === 0 ? (
                  <p className="bg-surface text-muted-foreground rounded-xl border px-5 py-6 text-sm">
                    No forms yet. Start from one of the starter forms below, or make your own.
                  </p>
                ) : (
                  <ul className="bg-surface divide-y rounded-xl border">
                    {active.map((f) => (
                      <li
                        key={f.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <Link
                          href={`${base}/${f.id}`}
                          className="flex min-w-0 items-center gap-3 hover:underline"
                        >
                          <ClipboardListIcon className="text-walnut size-4 shrink-0" aria-hidden />
                          <span className="truncate font-semibold">{f.name}</span>
                          {f.is_private ? (
                            <LockIcon
                              className="text-muted-foreground size-3.5 shrink-0"
                              aria-label="Private answers"
                            />
                          ) : null}
                        </Link>
                        <span className="flex flex-wrap items-center gap-3">
                          <span className="text-muted-foreground text-xs">
                            {f.fieldCount} question{f.fieldCount === 1 ? "" : "s"} · updated{" "}
                            {formatDate(f.updated_at.slice(0, 10))}
                          </span>
                          {featureOn && staff.length && f.fieldCount ? (
                            <AssignFormDialog
                              slug={slug}
                              forms={[{ id: f.id, name: f.name }]}
                              staff={staff}
                              fixedFormId={f.id}
                              trigger={
                                <Button variant="outline" size="sm">
                                  Send
                                </Button>
                              }
                            />
                          ) : null}
                          <ActionButton
                            action={setFormArchived}
                            hidden={{ slug, id: f.id, archive: "true" }}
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
                  sp.archived === "1" ? (
                    <ul className="bg-surface divide-y rounded-xl border opacity-80">
                      {archived.map((f) => (
                        <li
                          key={f.id}
                          className="flex items-center justify-between gap-3 px-5 py-3"
                        >
                          <span className="text-muted-foreground truncate">{f.name}</span>
                          <ActionButton
                            action={setFormArchived}
                            hidden={{ slug, id: f.id, archive: "false" }}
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
                    Starter forms
                  </h2>
                  <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
                    Ready-made forms to start from. Change any question before you save.
                  </p>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {STARTER_FORMS.map((s) => (
                    <li key={s.key} className="bg-surface flex flex-col rounded-xl border p-5">
                      <SparklesIcon className="text-primary size-5" aria-hidden />
                      <h3 className="mt-3 font-semibold">{s.name}</h3>
                      <p className="text-muted-foreground mt-1 flex-1 text-sm">{s.description}</p>
                      <p className="text-muted-foreground mt-3 text-xs">
                        {s.fields.length} questions
                      </p>
                      {featureOn ? (
                        <Button asChild variant="outline" size="sm" className="mt-4 w-fit">
                          <Link href={`${base}/new?starter=${s.key}`}>Use this form</Link>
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
