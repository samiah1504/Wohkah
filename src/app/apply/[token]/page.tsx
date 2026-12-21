import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BriefcaseIcon, CalendarIcon, CircleCheckIcon, MapPinIcon, WalletIcon } from "lucide-react";
import { Logo, CriftAttribution } from "@/components/brand/logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui/display";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDate } from "@/lib/dates";
import { EMPLOYMENT_TYPES, type EmploymentType } from "@/lib/copy/staff";
import { getPublicOpening } from "@/lib/applications";
import { ApplyForm } from "@/modules/recruitment/components/apply-form";

export const metadata: Metadata = { title: "Apply for a job", robots: { index: false } };

export default function ApplyPage(props: PageProps<"/apply/[token]">) {
  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-10 sm:py-14">
      <Link href="/" aria-label="WOHKAH home" className="mb-8">
        <Logo />
      </Link>
      <main className="w-full max-w-2xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Opening params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </main>
      <footer className="mt-auto pt-10">
        <CriftAttribution />
      </footer>
    </div>
  );
}

async function Opening({
  params,
  searchParams,
}: {
  params: PageProps<"/apply/[token]">["params"];
  searchParams: PageProps<"/apply/[token]">["searchParams"];
}) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const opening = isSupabaseConfigured() ? await getPublicOpening(token) : null;

  if (sp.sent === "1") {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <CircleCheckIcon className="text-success mb-2 size-10" aria-hidden />
          <CardTitle className="text-2xl">Application sent</CardTitle>
          <CardDescription>
            Thank you for applying
            {opening ? ` for ${opening.title} at ${opening.companyName}` : ""}. The business will
            contact you if they&apos;d like to take your application further.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!opening) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">This job isn&apos;t taking applications</CardTitle>
          <CardDescription>
            The link may be wrong, or the business has closed applications for this job. Ask the
            business for a new link.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const facts = [
    {
      icon: BriefcaseIcon,
      text: EMPLOYMENT_TYPES[opening.employmentType as EmploymentType] ?? null,
    },
    { icon: MapPinIcon, text: opening.location },
    { icon: WalletIcon, text: opening.salaryText },
    {
      icon: CalendarIcon,
      text: opening.closingDate ? `Apply by ${formatDate(opening.closingDate)}` : null,
    },
  ].filter((f) => f.text);

  return (
    <div className="grid gap-6">
      <section aria-labelledby="job-title" className="grid gap-4">
        <div>
          <p className="text-muted-foreground text-sm font-semibold">{opening.companyName}</p>
          <h1 id="job-title" className="font-heading text-3xl font-bold tracking-tight">
            {opening.title}
          </h1>
        </div>
        {facts.length ? (
          <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {facts.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="size-4" aria-hidden /> {text}
              </li>
            ))}
          </ul>
        ) : null}
        {opening.description ? (
          <div className="bg-surface rounded-xl border px-5 py-4 text-sm leading-relaxed whitespace-pre-line">
            {opening.description}
          </div>
        ) : null}
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Apply</CardTitle>
          <CardDescription>
            Your application goes straight to {opening.companyName}. You don&apos;t need an account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ApplyForm token={token} askCoverLetter={opening.askCoverLetter} />
        </CardContent>
      </Card>
    </div>
  );
}
