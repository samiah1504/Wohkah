import Link from "next/link";
import { cn } from "@/lib/utils";

/** Tabs across the Forms pages. */
export function FormsNav({
  slug,
  current,
  showLibrary,
}: {
  slug: string;
  current: "sent" | "library";
  showLibrary: boolean;
}) {
  if (!showLibrary) return null;
  const items: ["sent" | "library", string, string][] = [
    ["sent", "Sent forms", `/w/${slug}/forms`],
    ["library", "Your forms", `/w/${slug}/forms/library`],
  ];
  return (
    <nav aria-label="Forms" className="-mx-4 mb-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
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
