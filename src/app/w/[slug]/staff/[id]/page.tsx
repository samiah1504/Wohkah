import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import { TenantPage } from "@/components/shell/tenant-page";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { can } from "@/lib/permissions";
import {
  getStaffMember,
  getStaffPrivate,
  listStaffDocuments,
  listStaffHistory,
} from "@/modules/staff/server/queries";
import {
  DocumentsTab,
  HistoryTab,
  OverviewTab,
  PrivateTab,
  ProfileHeader,
  ProfileTabs,
  type ProfileTab,
} from "@/modules/staff/components/profile-view";
import {
  ChangeStatus,
  InviteToPortal,
  UploadDocument,
} from "@/modules/staff/components/profile-actions";
import { listContracts, staffJobDescription } from "@/modules/documents/server/queries";
import { ContractsTab, JobDescriptionTab } from "@/modules/documents/components/staff-tabs";
import { hasFeature } from "@/lib/entitlements";
import { todayIn } from "@/lib/dates";
import { SETUP_COPY } from "@/lib/copy/setup";
import { listSetupTemplates, staffSetups } from "@/modules/staff-setup/server/queries";
import { NoSetup, SetupChecklist } from "@/modules/staff-setup/components/checklist";
import { StartSetupDialog } from "@/modules/staff-setup/components/setup-actions";
import { listForms, staffAssignments } from "@/modules/forms/server/queries";
import { AssignmentList } from "@/modules/forms/components/answers";
import { AssignFormDialog } from "@/modules/forms/components/form-actions";

export const metadata: Metadata = { title: "Staff record" };

export default function StaffProfilePage(props: PageProps<"/w/[slug]/staff/[id]">) {
  return (
    <TenantPage params={props.params} anyOf={["staff.view"]}>
      {async (ctx) => {
        const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
        const staff = await getStaffMember(ctx, id);
        if (!staff) notFound();
        const slug = ctx.company.slug;
        const base = `/w/${slug}/staff/${staff.id}`;
        const canPrivate = can(ctx, "staff.sensitive");
        const canManage = can(ctx, "staff.manage");
        const requested = typeof sp.tab === "string" ? sp.tab : "overview";
        const canContracts = can(ctx, "contracts.manage");
        const tab: ProfileTab =
          requested === "history" ||
          requested === "job" ||
          requested === "setup" ||
          requested === "forms" ||
          (canContracts && requested === "contracts") ||
          (canPrivate && (requested === "private" || requested === "documents"))
            ? requested
            : "overview";

        const notice =
          sp.added === "1"
            ? `${staff.full_name} has been added.`
            : sp.saved === "1"
              ? "Changes saved."
              : sp.started === "1"
                ? "Setup started. They see their part of the checklist in the staff portal."
                : sp.hired === "1"
                  ? `${staff.full_name} is now on your staff. Next, start their new staff setup and invite them to the staff portal.`
                  : null;

        return (
          <div className="grid gap-6">
            <Link
              href={`/w/${slug}/staff`}
              className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
            >
              <ArrowLeftIcon className="size-4" aria-hidden /> All staff
            </Link>
            {notice ? <Alert variant="success">{notice}</Alert> : null}
            <ProfileHeader
              staff={staff}
              actions={
                canManage ? (
                  <>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`${base}/edit`}>
                        <PencilIcon /> Edit
                      </Link>
                    </Button>
                    <ChangeStatus
                      slug={slug}
                      id={staff.id}
                      name={staff.first_name ?? staff.full_name}
                      status={staff.status}
                    />
                    {!staff.member_id && can(ctx, "members.invite") ? (
                      <InviteToPortal slug={slug} id={staff.id} email={staff.email} />
                    ) : null}
                  </>
                ) : null
              }
            />
            <ProfileTabs
              base={base}
              current={tab}
              showPrivate={canPrivate}
              extra={[
                ["setup", SETUP_COPY.staffTab],
                ["forms", "Forms"],
                ["job", "Job description"],
                ...(canContracts ? ([["contracts", "Contracts"]] as [ProfileTab, string][]) : []),
              ]}
            />
            {tab === "forms" ? <FormsTab ctx={ctx} staff={staff} canManage={canManage} /> : null}
            {tab === "setup" ? <SetupTab ctx={ctx} staff={staff} canManage={canManage} /> : null}
            {tab === "job" ? (
              <JobDescriptionTab
                slug={slug}
                jd={await staffJobDescription(ctx, staff.id)}
                self={false}
                timezone={ctx.company.timezone}
                manageHref={
                  can(ctx, "job_descriptions.manage")
                    ? `/w/${slug}/documents/job-descriptions`
                    : undefined
                }
              />
            ) : null}
            {tab === "contracts" ? (
              <ContractsTab
                slug={slug}
                rows={await listContracts(ctx, "all", staff.id)}
                self={false}
                newHref={`/w/${slug}/documents/contracts/new?staff=${staff.id}`}
              />
            ) : null}
            {tab === "overview" ? <OverviewTab staff={staff} base={base} /> : null}
            {tab === "private" ? (
              <PrivateTab
                data={await getStaffPrivate(ctx, staff.id)}
                editHref={`${base}/private`}
              />
            ) : null}
            {tab === "documents" ? (
              <DocumentsTab
                slug={slug}
                base={base}
                docs={await listStaffDocuments(ctx, staff.id)}
                canManage={canManage}
                upload={
                  canManage ? <UploadDocument slug={slug} employeeId={staff.id} /> : undefined
                }
              />
            ) : null}
            {tab === "history" ? (
              <HistoryTab
                items={await listStaffHistory(ctx, staff.id)}
                timezone={ctx.company.timezone}
              />
            ) : null}
          </div>
        );
      }}
    </TenantPage>
  );
}

async function SetupTab({
  ctx,
  staff,
  canManage,
}: {
  ctx: Parameters<typeof staffSetups>[0];
  staff: { id: string; full_name: string; job_title: string | null; start_date: string | null };
  canManage: boolean;
}) {
  const slug = ctx.company.slug;
  const today = todayIn(ctx.company.timezone);
  const featureOn = hasFeature(ctx, "advanced_onboarding");
  const [setups, templates] = await Promise.all([
    staffSetups(ctx, staff.id),
    canManage && featureOn ? listSetupTemplates(ctx) : Promise.resolve([]),
  ]);
  const hasOpen = setups.some((s) => s.status === "in_progress");
  const start =
    canManage && featureOn && !hasOpen ? (
      <StartSetupDialog
        slug={slug}
        staff={[staff]}
        templates={templates}
        today={today}
        fixedStaffId={staff.id}
      />
    ) : undefined;
  if (setups.length === 0) return <NoSetup self={false} action={start} />;
  return (
    <div className="grid gap-4">
      {start ? <div className="flex justify-end">{start}</div> : null}
      {setups.map((s) => (
        <SetupChecklist
          key={s.id}
          slug={slug}
          setup={s}
          mode="manager"
          today={today}
          documentBase={`/w/${slug}/staff/${staff.id}`}
          canManage={canManage}
        />
      ))}
    </div>
  );
}

async function FormsTab({
  ctx,
  staff,
  canManage,
}: {
  ctx: Parameters<typeof staffAssignments>[0];
  staff: { id: string; full_name: string; job_title: string | null };
  canManage: boolean;
}) {
  const slug = ctx.company.slug;
  const canSend = canManage && hasFeature(ctx, "advanced_onboarding");
  const [rows, forms] = await Promise.all([
    staffAssignments(ctx, staff.id),
    canSend ? listForms(ctx) : Promise.resolve([]),
  ]);
  const sendable = forms.filter((f) => f.fieldCount > 0);
  return (
    <div className="grid gap-4">
      {canSend && sendable.length ? (
        <div className="flex justify-end">
          <AssignFormDialog slug={slug} forms={sendable} staff={[staff]} fixedStaffId={staff.id} />
        </div>
      ) : null}
      <AssignmentList
        rows={rows}
        showPerson={false}
        hrefFor={(r) => `/w/${slug}/forms/sent/${r.id}`}
        empty={{
          title: "No forms sent yet",
          description:
            "Send a form, such as staff details or guarantor details, for them to fill in.",
        }}
      />
    </div>
  );
}
