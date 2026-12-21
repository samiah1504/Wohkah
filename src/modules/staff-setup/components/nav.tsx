import Link from "next/link";
import { cn } from "@/lib/utils";

/** Tabs across the New staff setup pages. */
export function SetupNav({
  slug,
  current,
  showChecklists,
}: {
  slug: string;
  current: "setups" | "checklists";
  showChecklists: boolean;
}) {
  if (!showChecklists) return null;
  const items: ["setups" | "checklists", string, string][] = [
    ["setups", "Setups", `/w/${slug}/new-staff`],
    ["checklists", "Checklists", `/w/${slug}/new-staff/templates`],
  ];
  return (
    <nav
      aria-label="New staff setup"
      className="-mx-4 mb-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex gap-6">
        {items.map(([key, label, href]) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={current === key ? "page" : undefined}
              className={cn(
                "-mb-px block border-b-2 py-3 text-sm font-semibold whitespace-nowrap",
                current === key
                  ? "border-primary text-walnut"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
