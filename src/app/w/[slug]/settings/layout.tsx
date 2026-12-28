import { Suspense } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { SettingsTabs, type SettingsTab } from "@/components/shell/settings-tabs";
import { can, type Permission } from "@/lib/permissions";
import { requireTenant } from "@/lib/tenancy";

const SETTINGS_SECTIONS: { key: string; label: string; anyOf: Permission[] | null }[] = [
  { key: "", label: "Overview", anyOf: null },
  { key: "company", label: "Business profile", anyOf: null },
  { key: "branches", label: "Branches", anyOf: ["branches.manage"] },
  { key: "work-locations", label: "Work locations", anyOf: ["work_locations.manage"] },
  { key: "attendance", label: "Attendance", anyOf: ["attendance.manage"] },
  { key: "leave", label: "Leave", anyOf: ["leave.manage"] },
  { key: "salaries", label: "Salaries", anyOf: ["salaries.manage"] },
  { key: "../members", label: "Team Access", anyOf: ["members.view"] },
  { key: "../roles", label: "Roles", anyOf: ["roles.view"] },
  { key: "holidays", label: "Holidays", anyOf: ["holidays.manage"] },
  { key: "subscription", label: "Subscription", anyOf: ["subscription.view"] },
  { key: "audit", label: "Activity log", anyOf: ["audit.view"] },
];

export default function SettingsLayout({ children, params }: LayoutProps<"/w/[slug]/settings">) {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Your business details and how WOHKAH is set up for you."
        className="mb-4"
      />
      <Suspense fallback={<div className="mb-6 h-10" />}>
        <Tabs params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function Tabs({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  const tabs: SettingsTab[] = SETTINGS_SECTIONS.filter(
    (s) => s.anyOf === null || s.anyOf.some((p) => can(ctx, p)),
  ).map((s) => ({
    label: s.label,
    href: s.key.startsWith("../")
      ? `/w/${slug}/${s.key.slice(3)}`
      : `/w/${slug}/settings${s.key ? `/${s.key}` : ""}`,
  }));
  return <SettingsTabs tabs={tabs} />;
}
